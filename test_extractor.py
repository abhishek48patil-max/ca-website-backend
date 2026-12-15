
from extractor import extract_pdf_tables

pdf_path = input("Enter PDF file path: ").strip().strip('"')

try:
    tables = extract_pdf_tables(pdf_path)

    print("\nEXTRACTION RESULT")
    print("-----------------")
    print("Total tables:", len(tables))

    for table in tables:

        print(
            f"\nPage: {table['page']} | "
            f"Table: {table['table_number']} | "
            f"Rows: {table['row_count']} | "
            f"Columns: {table['column_count']} | "
            f"Method: {table['method']}"
        )

        for row in table["rows"][:5]:
            print(row)

except Exception as error:
    print("ERROR:", repr(error))
