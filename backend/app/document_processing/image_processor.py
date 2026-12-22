import os
import io
import uuid
import hashlib
import colorsys
import logging
from collections import Counter
from typing import Dict, Any, List, Optional, Tuple
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
import pymupdf

from backend.app.core.config import settings

logger = logging.getLogger("examora.document_processing.image")


class ImageProcessor:
    """
    Handles PDF image extraction, perceptual deduplication (dHash + SHA256),
    preprocessing, full-page scan classification, and high-fidelity page preview generation.
    """

    @classmethod
    def get_extracted_images_dir(cls) -> str:
        d = os.path.join(settings.UPLOAD_DIR, "extracted_images")
        os.makedirs(d, exist_ok=True)
        return d

    @classmethod
    def get_page_previews_dir(cls) -> str:
        d = os.path.join(settings.UPLOAD_DIR, "page_previews")
        os.makedirs(d, exist_ok=True)
        return d

    @classmethod
    def compute_sha256(cls, data: bytes) -> str:
        return hashlib.sha256(data).hexdigest()

    @classmethod
    def compute_dhash(cls, image_bytes: bytes, hash_size: int = 8) -> int:
        """
        Computes 64-bit difference hash (dHash) to measure visual similarity.
        Insensitive to resolution scaling, compression, and minor raster noise.
        """
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                gray = img.convert("L")
                resized = gray.resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
                diff = 0
                for row in range(hash_size):
                    for col in range(hash_size):
                        pixel_left = resized.getpixel((col, row))
                        pixel_right = resized.getpixel((col + 1, row))
                        diff = (diff << 1) | (1 if pixel_left > pixel_right else 0)
                return diff
        except Exception as e:
            logger.warning("Error computing dhash: %s", str(e))
            return 0

    @classmethod
    def hamming_distance(cls, h1: int, h2: int) -> int:
        """Counts differing bits between two 64-bit hashes."""
        return bin(h1 ^ h2).count("1")

    @classmethod
    def _to_rgb_image(cls, img: Image.Image) -> Image.Image:
        """Flattens alpha/palette modes onto a clean white RGB canvas."""
        if img.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", img.size, (255, 255, 255))
            if img.mode == "P":
                img = img.convert("RGBA")
            if img.mode == "RGBA":
                bg.paste(img, mask=img.split()[3])
            else:
                bg.paste(img)
            return bg
        if img.mode != "RGB":
            return img.convert("RGB")
        return img

    @staticmethod
    def _classify_rgb_color(r: int, g: int, b: int) -> str:
        """Maps an RGB pixel to a human-readable color name suitable for color-blind cues."""
        h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        hue_deg = h * 360.0

        # Neutral / grayscale check
        if s < 0.16 or v < 0.14:
            if v < 0.22:
                return "black"
            if v < 0.50:
                return "dark gray"
            if v < 0.85:
                return "light gray"
            return "white"

        if s < 0.24 and v > 0.85:
            return "light gray"

        if hue_deg < 15.0 or hue_deg >= 340.0:
            return "pink" if (s < 0.55 and v > 0.70) else "red"
        if hue_deg < 42.0:
            return "brown" if v < 0.55 else "orange"
        if hue_deg < 70.0:
            return "yellow"
        if hue_deg < 160.0:
            return "green"
        if hue_deg < 195.0:
            return "cyan/teal"
        if hue_deg < 255.0:
            return "blue"
        if hue_deg < 315.0:
            return "purple"
        return "pink"

    @classmethod
    def analyze_image_visual_attributes(cls, image_bytes: bytes) -> Dict[str, Any]:
        """
        Inspects actual image pixels to extract dominant foreground colors,
        background tone, orientation, and color-blind accessibility summaries.
        """
        if not image_bytes:
            return {}
        try:
            with Image.open(io.BytesIO(image_bytes)) as raw_img:
                orig_w, orig_h = raw_img.size
                rgb = cls._to_rgb_image(raw_img)
                sample = rgb.copy()
                sample.thumbnail((96, 96), Image.Resampling.BILINEAR)
                sw, sh = sample.size
                raw_pixels = sample.get_flattened_data() if hasattr(sample, "get_flattened_data") else sample.getdata()
                pixels = list(raw_pixels)
                if not pixels:
                    return {}

                # Estimate background color from outer border pixels
                border_pixels: List[Tuple[int, int, int]] = []
                for x in range(sw):
                    border_pixels.append(pixels[x])
                    border_pixels.append(pixels[(sh - 1) * sw + x])
                for y in range(sh):
                    border_pixels.append(pixels[y * sw])
                    border_pixels.append(pixels[y * sw + (sw - 1)])

                bg_counts = Counter(cls._classify_rgb_color(r, g, b) for r, g, b in border_pixels)
                bg_color = bg_counts.most_common(1)[0][0] if bg_counts else "white"

                fg_counts: Counter[str] = Counter()
                fg_rgb_sums: Dict[str, List[int]] = {}
                for r, g, b in pixels:
                    cname = cls._classify_rgb_color(r, g, b)
                    if cname == bg_color:
                        continue
                    fg_counts[cname] += 1
                    acc = fg_rgb_sums.setdefault(cname, [0, 0, 0, 0])
                    acc[0] += r
                    acc[1] += g
                    acc[2] += b
                    acc[3] += 1

                # If image is uniform / single-color, include background itself
                total_fg = sum(fg_counts.values())
                if total_fg == 0:
                    fg_counts[bg_color] = len(pixels)
                    total_fg = len(pixels)
                    r_sum = sum(p[0] for p in pixels)
                    g_sum = sum(p[1] for p in pixels)
                    b_sum = sum(p[2] for p in pixels)
                    fg_rgb_sums[bg_color] = [r_sum, g_sum, b_sum, total_fg]

                color_details: List[Dict[str, Any]] = []
                for cname, cnt in fg_counts.most_common():
                    pct = round((cnt / total_fg) * 100.0, 1)
                    if pct < 2.0 and len(color_details) >= 1:
                        continue
                    r_s, g_s, b_s, n = fg_rgb_sums[cname]
                    avg_hex = f"#{int(r_s / n):02x}{int(g_s / n):02x}{int(b_s / n):02x}"
                    color_details.append({
                        "color": cname,
                        "percentage": pct,
                        "hex": avg_hex,
                    })

                dominant_colors = [c["color"] for c in color_details[:5]]
                neutral_set = {"black", "dark gray", "light gray", "white"}
                chromatic_colors = [c for c in dominant_colors if c not in neutral_set]
                is_monochrome = len(chromatic_colors) == 0
                is_multicolor = len(chromatic_colors) >= 2

                if orig_w > orig_h * 1.15:
                    orientation = "landscape"
                elif orig_h > orig_w * 1.15:
                    orientation = "portrait"
                else:
                    orientation = "square"

                if is_monochrome:
                    fg_desc = " and ".join(dominant_colors[:2]) if dominant_colors else "dark"
                    color_summary = f"Monochrome {fg_desc} artwork on a {bg_color} background."
                else:
                    # Highlight chromatic colors prominently for color-blind recognition
                    chromatic_parts = [
                        f"{c['color']} ({int(round(c['percentage']))}%)"
                        for c in color_details
                        if c["color"] not in neutral_set
                    ][:4]
                    if len(chromatic_parts) == 1:
                        color_list_str = chromatic_parts[0]
                    elif len(chromatic_parts) == 2:
                        color_list_str = f"{chromatic_parts[0]} and {chromatic_parts[1]}"
                    else:
                        color_list_str = ", ".join(chromatic_parts[:-1]) + f", and {chromatic_parts[-1]}"
                    color_summary = f"Colors present: {color_list_str} on a {bg_color} background."
                    if is_multicolor:
                        color_summary += " Multiple distinct colors are used; verify labels/patterns are paired with each color for color-blind students."

                return {
                    "width": orig_w,
                    "height": orig_h,
                    "orientation": orientation,
                    "background_color": bg_color,
                    "dominant_colors": dominant_colors,
                    "chromatic_colors": chromatic_colors,
                    "color_details": color_details[:5],
                    "is_monochrome": is_monochrome,
                    "is_multicolor": is_multicolor,
                    "color_summary": color_summary,
                }
        except Exception as e:
            logger.warning("Failed analyzing image visual attributes: %s", str(e))
            return {}

    @classmethod
    def preprocess_image_for_ocr(cls, image_bytes: bytes, min_width: int = 1000) -> bytes:
        """
        Enhances image resolution and contrast for optimal OCR word recognition.
        """
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                img = cls._to_rgb_image(img)

                # Upscale if image is small/low-res
                w, h = img.size
                if w < min_width and w > 0:
                    scale = min(3.0, max(1.5, min_width / float(w)))
                    new_w = int(w * scale)
                    new_h = int(h * scale)
                    img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)

                # Convert to grayscale
                gray = img.convert("L")

                # Dynamic range normalization (autocontrast) to counter uneven illumination and shadows
                normalized = ImageOps.autocontrast(gray, cutoff=1)

                # Enhance contrast
                enhancer = ImageEnhance.Contrast(normalized)
                enhanced = enhancer.enhance(1.6)

                # Unsharp mask for crisp character edges without eroding fine math strokes
                sharpened = enhanced.filter(ImageFilter.UnsharpMask(radius=1.5, percent=150, threshold=3))

                out_buf = io.BytesIO()
                sharpened.save(out_buf, format="PNG")
                return out_buf.getvalue()
        except Exception as e:
            logger.warning("Error preprocessing image for OCR: %s", str(e))
            return image_bytes

    @classmethod
    def extract_page_images(
        cls,
        doc: pymupdf.Document,
        page: pymupdf.Page,
        page_idx: int,
        seen_images: Optional[List[Dict[str, Any]]] = None
    ) -> List[Dict[str, Any]]:
        """
        Extracts all embedded images from a page, determines their bounding boxes,
        perceptually deduplicates repeated banners, and preserves unique question graphics.
        """
        if seen_images is None:
            seen_list = []
        elif isinstance(seen_images, dict):
            seen_list = list(seen_images.values())
        else:
            seen_list = list(seen_images)

        extracted: List[Dict[str, Any]] = []
        page_rect = page.rect
        page_area = max(1.0, page_rect.width * page_rect.height)
        image_list = page.get_images(full=True)

        for img_info in image_list:
            xref = img_info[0]
            try:
                base_image = doc.extract_image(xref)
                if not base_image:
                    continue

                image_bytes = base_image.get("image")
                ext = base_image.get("ext", "png")
                width = base_image.get("width", 0)
                height = base_image.get("height", 0)

                # Filter out tiny decorative icons or lines (under 25x25 px)
                if width < 25 or height < 25:
                    continue

                img_sha256 = cls.compute_sha256(image_bytes)
                img_dhash = cls.compute_dhash(image_bytes)

                # Get bounding box on the page
                rects = page.get_image_rects(xref)
                if rects:
                    r = rects[0]
                    bbox = [round(r.x0, 2), round(r.y0, 2), round(r.x1, 2), round(r.y1, 2)]
                    img_area = (r.x1 - r.x0) * (r.y1 - r.y0)
                else:
                    bbox = [0.0, 0.0, round(page_rect.width, 2), round(page_rect.height, 2)]
                    img_area = page_area

                area_ratio = img_area / page_area
                is_full_page_scan = area_ratio >= 0.75 or (width >= 800 and height >= 1000 and area_ratio >= 0.65)

                # Classify rough image type
                aspect_ratio = round(width / max(1, height), 2)
                if is_full_page_scan:
                    img_type = "scanned_page"
                elif width > height * 2.5 and height < 200:
                    img_type = "equation"
                elif abs(width - height) < 300 and width > 200:
                    img_type = "diagram"
                else:
                    img_type = "figure"

                # Check Perceptual Deduplication against previously seen images
                matched_prev: Optional[Dict[str, Any]] = None

                for prev in seen_list:
                    # 1. Exact byte match
                    if prev.get("sha256") == img_sha256:
                        matched_prev = prev
                        break

                    # 2. Perceptual dHash check (for re-scaled or re-compressed banners / logos)
                    dist = cls.hamming_distance(img_dhash, prev.get("dhash", 0))
                    prev_ar = prev.get("aspect_ratio", 1.0)
                    ar_diff = abs(aspect_ratio - prev_ar)

                    # Only deduplicate if visually almost identical (dist <= 3) AND similar aspect ratio
                    # NEVER deduplicate distinct question diagrams (dist > 4)
                    if dist <= 3 and ar_diff < 0.15:
                        # Protect distinct question diagrams on different pages
                        if img_type not in ("diagram", "figure") or prev.get("image_type") == "banner":
                            matched_prev = prev
                            break

                if matched_prev:
                    item = dict(matched_prev)
                    item["page_number"] = page_idx + 1
                    item["bbox"] = bbox
                    item["is_duplicate"] = True
                    extracted.append(item)
                    continue

                # Save new unique image safely
                img_id = uuid.uuid4().hex[:12]
                filename = f"img_p{page_idx + 1}_{img_id}.{ext}"
                target_path = os.path.join(cls.get_extracted_images_dir(), filename)

                with open(target_path, "wb") as f:
                    f.write(image_bytes)

                record = {
                    "image_id": img_id,
                    "image_url": f"/uploads/extracted_images/{filename}",
                    "local_path": target_path,
                    "page_number": page_idx + 1,
                    "bbox": bbox,
                    "width": width,
                    "height": height,
                    "aspect_ratio": aspect_ratio,
                    "area_ratio": round(area_ratio, 3),
                    "is_full_page_scan": is_full_page_scan,
                    "sha256": img_sha256,
                    "dhash": img_dhash,
                    "image_type": img_type,
                    "raw_bytes": image_bytes,
                    "is_duplicate": False,
                    "alt_text": None,
                    "ocr_text": None
                }

                if isinstance(seen_images, dict):
                    seen_images[img_sha256] = record
                elif isinstance(seen_images, list):
                    seen_images.append(record)
                seen_list.append(record)
                extracted.append(record)

            except Exception as e:
                logger.warning("Failed extracting image xref %s on page %d: %s", xref, page_idx + 1, str(e))

        return extracted

    @classmethod
    def render_page_preview(cls, page: pymupdf.Page, page_idx: int, doc_id: Any) -> str:
        """
        Renders an original PDF page into a high-resolution PNG for side-by-side faculty review.
        """
        try:
            pix = page.get_pixmap(matrix=pymupdf.Matrix(2.0, 2.0))
            filename = f"preview_doc{doc_id}_p{page_idx + 1}.png"
            target_path = os.path.join(cls.get_page_previews_dir(), filename)
            pix.save(target_path)
            return f"/uploads/page_previews/{filename}"
        except Exception as e:
            logger.warning("Failed rendering page preview for page %d: %s", page_idx + 1, str(e))
            return ""
