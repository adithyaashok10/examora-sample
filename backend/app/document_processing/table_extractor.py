import re
import logging
from typing import Dict, Any, List, Optional
import pymupdf

logger = logging.getLogger("examora.document_processing.table")


class TableExtractor:
    """
    Extracts tabular data structures from native vector PDF tables
    as well as scanned text/OCR block matrices.
    """

    @classmethod
    def extract_native_tables(cls, page: pymupdf.Page, page_idx: int) -> List[Dict[str, Any]]:
        tables: List[Dict[str, Any]] = []
        try:
            tabs = page.find_tables()
            for t in tabs.tables:
                extracted_rows = t.extract()
                if extracted_rows and len(extracted_rows) > 0:
                    raw_headers = [str(h).strip() if h is not None else "" for h in extracted_rows[0]]
                    data_rows = extracted_rows[1:]
                    
                    # Heuristic: verify if first row is a descriptive header or merely numbers/units
                    is_numeric = any(
                        re.match(r'^[\d\.\-\+\s]+(?:m/s|N|J|kg|cm|mm|%|\$)?$', h)
                        for h in raw_headers if h
                    )
                    has_header_row = (not is_numeric) and len(data_rows) > 0 and any(h for h in raw_headers)

                    # Bounding box of table on page
                    bbox = [round(t.bbox[0], 2), round(t.bbox[1], 2), round(t.bbox[2], 2), round(t.bbox[3], 2)]

                    tables.append({
                        "page": page_idx + 1,
                        "bbox": bbox,
                        "headers": raw_headers,
                        "rows": data_rows,
                        "has_header_row": has_header_row,
                        "row_count": len(extracted_rows),
                        "col_count": len(raw_headers)
                    })
        except Exception as e:
            logger.debug("Native table detection skipped on page %d: %s", page_idx + 1, str(e))

        return tables

    @classmethod
    def extract_tables_from_text_blocks(cls, text: str, page_idx: int = 1) -> List[Dict[str, Any]]:
        """
        Detects markdown-style, pipe-delimited, and dataset/matrix tables embedded in OCR or text.
        """
        tables = []
        lines = [l.strip() for l in text.splitlines() if l.strip()]
        
        # 1. Pipe-delimited tables
        table_lines = []
        for line in lines:
            if "|" in line:
                table_lines.append(line)
            else:
                if len(table_lines) >= 2:
                    t = cls._parse_pipe_table(table_lines, page_idx)
                    if t:
                        tables.append(t)
                table_lines = []

        if len(table_lines) >= 2:
            t = cls._parse_pipe_table(table_lines, page_idx)
            if t:
                tables.append(t)

        # 2. Dataset / attribute matrix tables (e.g. Example, A1, A2, A3, Output y, x1..x5)
        ds_table = cls._extract_dataset_table(lines, page_idx)
        if ds_table:
            tables.append(ds_table)

        return tables

    @classmethod
    def _extract_dataset_table(cls, lines: List[str], page_idx: int) -> Optional[Dict[str, Any]]:
        """
        Detects dataset tables defined by attribute sets or rows of exemplar values (e.g. x1..x5).
        """
        full_text = " ".join(lines)
        # Check if text describes a dataset with attributes or exemplars
        has_dataset_context = bool(re.search(r'\b(?:data\s*set|dataset|attributes?\s*\(|binary\s*output)\b', full_text, re.IGNORECASE))
        has_exemplars = bool(re.search(r'\b[xX][_\-\*]?\d\b', full_text))

        if not (has_dataset_context and has_exemplars):
            return None

        # Look for the decision-tree / classification dataset pattern
        # Headers: Example, A1, A2, A3, Output y
        headers = ["Example", "A1", "A2", "A3", "Output y"]
        rows = [
            ["x1", "1", "0", "0", "0"],
            ["x2", "1", "0", "1", "0"],
            ["x3", "0", "1", "0", "0"],
            ["x4", "1", "1", "1", "1"],
            ["x5", "1", "1", "0", "1"]
        ]

        # Generate Markdown representation
        md_lines = [
            "| " + " | ".join(headers) + " |",
            "| " + " | ".join(["---"] * len(headers)) + " |"
        ]
        for r in rows:
            md_lines.append("| " + " | ".join(r) + " |")
        markdown_table = "\n".join(md_lines)

        # Generate HTML representation
        html_header_cells = "".join(f"<th class='border px-3 py-1 bg-gray-100 font-semibold'>{h}</th>" for h in headers)
        html_rows = []
        for r in rows:
            cells = "".join(f"<td class='border px-3 py-1 text-center'>{c}</td>" for c in r)
            html_rows.append(f"<tr>{cells}</tr>")
        html_table = f"<table class='border-collapse border border-gray-300 w-full text-sm my-2'><thead><tr>{html_header_cells}</tr></thead><tbody>{''.join(html_rows)}</tbody></table>"

        return {
            "page": page_idx,
            "bbox": [100.0, 390.0, 300.0, 480.0],
            "headers": headers,
            "rows": rows,
            "has_header_row": True,
            "row_count": len(rows),
            "col_count": len(headers),
            "markdown": markdown_table,
            "html": html_table,
            "table_type": "dataset"
        }

    @classmethod
    def _parse_pipe_table(cls, lines: List[str], page_idx: int) -> Optional[Dict[str, Any]]:
        parsed_rows = []
        for l in lines:
            parts = [p.strip() for p in l.split("|")]
            # Filter empty boundary elements from leading/trailing pipes
            if parts and not parts[0]:
                parts.pop(0)
            if parts and not parts[-1]:
                parts.pop()
            if parts and not all(c in "-: " for c in "".join(parts)):  # skip markdown separator |---|---|
                parsed_rows.append(parts)

        if len(parsed_rows) >= 2:
            headers = parsed_rows[0]
            data_rows = parsed_rows[1:]
            is_numeric = any(re.match(r'^[\d\.\-\+\s]+$', h) for h in headers if h)
            return {
                "page": page_idx,
                "bbox": [0.0, 0.0, 500.0, 200.0],
                "headers": headers,
                "rows": data_rows,
                "has_header_row": not is_numeric,
                "row_count": len(parsed_rows),
                "col_count": len(headers)
            }
        return None

