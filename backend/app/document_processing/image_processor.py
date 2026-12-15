import os
import io
import uuid
import hashlib
import logging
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
    def preprocess_image_for_ocr(cls, image_bytes: bytes, min_width: int = 1000) -> bytes:
        """
        Enhances image resolution and contrast for optimal OCR word recognition.
        """
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                # Convert RGBA / Palette to RGB
                if img.mode in ("RGBA", "LA", "P"):
                    bg = Image.new("RGB", img.size, (255, 255, 255))
                    if img.mode == "P":
                        img = img.convert("RGBA")
                    if img.mode == "RGBA":
                        bg.paste(img, mask=img.split()[3])
                    else:
                        bg.paste(img)
                    img = bg
                elif img.mode != "RGB":
                    img = img.convert("RGB")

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
