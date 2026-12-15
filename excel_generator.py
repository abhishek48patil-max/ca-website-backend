
import os
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font
from openpyxl.utils import get_column_letter


def safe_text(value):
    if value is None:
        return ""

    if isinstance(value, str):
        return value

    return str(value)


def calculate_column_width(worksheet, col_index):
    max_length = 0

    for row_index in range(1, worksheet.max_row + 1):

        value = worksheet.cell(
            row=row_index,
            column=col_index
        ).value

        if value is None:
            continue

        lines = str(value).splitlines()

        for line in lines:
            max_length = max(max_length, len(line))

    # Add spacing between columns.
    return min(max(max_length + 5, 16), 45)


def create_excel(output_path, tables):

    if not output_path:
        raise ValueError("Excel output path is missing.")

    if not isinstance(tables, (list, tuple)) or not tables:
        raise ValueError("No tables provided.")

    workbook = Workbook()
    workbook.remove(workbook.active)

    sheet_count = 0
    total_rows = 0

    for index, table in enumerate(tables, start=1):

        if not isinstance(table, dict):
            continue

        rows = table.get("rows")

        if not isinstance(rows, list) or not rows:
            continue

        normalized = []

        for row in rows:

            if row is None:
                row = []

            if not isinstance(row, (list, tuple)):
                row = [row]

            normalized.append([
                safe_text(cell) for cell in row
            ])

        if not normalized:
            continue

        width = max(
            (len(row) for row in normalized),
            default=0
        )

        if width == 0:
            continue

        sheet_name = str(
            table.get("name") or f"Table {index}"
        )[:31]

        worksheet = workbook.create_sheet(sheet_name)

        # Write exact table data in original order.
        for row in normalized:

            padded = row + [""] * (width - len(row))

            worksheet.append(padded)

        # Header formatting without changing its values.
        for cell in worksheet[1]:

            cell.font = Font(bold=True)

            cell.alignment = Alignment(
                horizontal="left",
                vertical="center",
                wrap_text=True,
                indent=1
            )

        # Automatically adjust every column width.
        for col_index in range(1, width + 1):

            column_letter = get_column_letter(col_index)

            worksheet.column_dimensions[
                column_letter
            ].width = calculate_column_width(
                worksheet,
                col_index
            )

        # Keep text inside its own cell.
        for row in worksheet.iter_rows():

            for cell in row:

                cell.alignment = Alignment(
                    horizontal="left",
                    vertical="center",
                    wrap_text=True,
                    indent=1
                )

        # Better readability.
        worksheet.freeze_panes = "A2"

        sheet_count += 1
        total_rows += len(normalized)

    if sheet_count == 0:
        raise ValueError("No usable table data found.")

    directory = os.path.dirname(os.path.abspath(output_path))

    os.makedirs(directory, exist_ok=True)

    workbook.save(output_path)

    return {
        "output_file": output_path,
        "sheet_count": sheet_count,
        "total_rows": total_rows
    }
