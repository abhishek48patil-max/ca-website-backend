
MAX_FILE_SIZE = 30 * 1024 * 1024


def validate_pdf(filename, file_bytes):

    if not filename or not filename.lower().endswith(".pdf"):
        raise ValueError("Please upload a PDF file.")

    if not file_bytes:
        raise ValueError("Uploaded PDF is empty.")

    if len(file_bytes) > MAX_FILE_SIZE:
        raise ValueError("PDF size must be below 30 MB.")

    if not file_bytes.startswith(b"%PDF-"):
        raise ValueError("Invalid PDF file.")

    return True
