
import os
import re
import pdfplumber


def cell_text(value):
    if value is None:
        return ""
    return str(value).replace("\r\n", "\n").replace("\r", "\n").strip()


def normalize_rows(rows):
    if not rows:
        return []

    result = []
    for row in rows:
        if row is None:
            row = []
        result.append([cell_text(cell) for cell in row])

    width = max((len(row) for row in result), default=0)

    return [
        row + [""] * (width - len(row))
        for row in result
    ]


def norm(value):
    return re.sub(r"[^a-z0-9]+", " ", str(value or "").lower()).strip()


def is_transaction_header(row):
    text = " ".join(norm(cell) for cell in row)

    date = any(x in text for x in [
        "date", "txn date", "transaction date",
        "posting date", "value date"
    ])

    description = any(x in text for x in [
        "description", "narration", "particulars",
        "transaction details", "remarks", "details"
    ])

    amount = any(x in text for x in [
        "debit", "credit", "withdrawal", "deposit",
        "balance", "amount", "cheque", "reference"
    ])

    return date and description and amount


def repeated_header(row, header):
    if row is None or header is None:
        return False

    if len(row) != len(header):
        return False

    return [norm(x) for x in row] == [norm(x) for x in header]


def column_edges(table):
    edges = set()

    cells = getattr(table, "cells", None) or []

    for cell in cells:
        if cell is None:
            continue

        try:
            if len(cell) >= 4:
                edges.add(round(float(cell[0]), 1))
                edges.add(round(float(cell[2]), 1))
        except (TypeError, ValueError, IndexError):
            continue

    return tuple(sorted(edges))


def same_columns(a, b):
    if not a or not b or len(a) != len(b):
        return False

    return all(abs(x - y) <= 4 for x, y in zip(a, b))


def extract_pdf_tables(pdf_path):

    if not os.path.isfile(pdf_path):
        raise FileNotFoundError("PDF file not found.")

    merged = []
    page_count = 0

    with pdfplumber.open(pdf_path) as pdf:

        page_count = len(pdf.pages)

        for page_number, page in enumerate(pdf.pages, start=1):

            try:
                detected = page.find_tables()
            except Exception:
                continue

            current_tables = []

            for table in detected:

                try:
                    extracted = table.extract()
                except Exception:
                    continue

                rows = normalize_rows(extracted)

                if len(rows) < 2:
                    continue

                bbox = getattr(table, "bbox", None)

                if not bbox or len(bbox) != 4:
                    continue

                current_tables.append({
                    "rows": rows,
                    "edges": column_edges(table),
                    "bbox": tuple(float(x) for x in bbox),
                    "height": float(page.height),
                    "start": page_number,
                    "end": page_number
                })

            current_tables.sort(key=lambda x: x["bbox"][1])

            for current in current_tables:

                previous = None

                for old in reversed(merged):

                    if old["end"] != page_number - 1:
                        continue

                    old_bottom = old["bbox"][3] / old["height"]
                    new_top = current["bbox"][1] / current["height"]

                    if old_bottom < 0.70 or new_top > 0.30:
                        continue

                    if same_columns(old["edges"], current["edges"]):
                        previous = old
                        break

                if previous:

                    incoming = current["rows"]
                    header = previous["rows"][0]

                    if incoming and repeated_header(incoming[0], header):
                        incoming = incoming[1:]

                    previous["rows"].extend(incoming)
                    previous["end"] = page_number
                    previous["bbox"] = current["bbox"]
                    previous["height"] = current["height"]

                else:
                    merged.append({
                        "rows": [row[:] for row in current["rows"]],
                        "edges": current["edges"],
                        "bbox": current["bbox"],
                        "height": current["height"],
                        "start": page_number,
                        "end": page_number
                    })

    final_tables = []

    for candidate in merged:

        rows = candidate["rows"]

        header_index = None

        for index, row in enumerate(rows[:10]):
            if is_transaction_header(row):
                header_index = index
                break

        if header_index is None:
            continue

        rows = rows[header_index:]

        if len(rows) < 2:
            continue

        header = rows[0]
        cleaned = [header]

        for row in rows[1:]:

            if repeated_header(row, header):
                continue

            if row is None:
                row = []

            cleaned.append(row)

        width = max((len(row) for row in cleaned), default=0)

        if width < 3:
            continue

        cleaned = [
            row + [""] * (width - len(row))
            for row in cleaned
        ]

        final_tables.append({
            "name": f"Table {len(final_tables) + 1}",
            "rows": cleaned,
            "row_count": len(cleaned),
            "column_count": width,
            "page_start": candidate["start"],
            "page_end": candidate["end"]
        })

    if not final_tables:
        raise ValueError(
            "No transaction table detected in this PDF."
        )

    return {
        "success": True,
        "tables": final_tables,
        "table_count": len(final_tables),
        "total_rows": sum(x["row_count"] for x in final_tables),
        "page_count": page_count
    }
