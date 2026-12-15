
import os
import tempfile
from io import BytesIO

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from extractor import extract_pdf_tables
from excel_generator import create_excel


app = FastAPI(title="Universal PDF to Excel Converter", version="3.0")


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"status": "success", "message": "Backend running"}


@app.get("/api/health")
def health():
    return {"status": "healthy"}


@app.post("/api/convert")
async def convert_pdf(file: UploadFile = File(...)):

    pdf_path = None
    excel_path = None

    try:
        if not file.filename or not file.filename.lower().endswith(".pdf"):
            raise HTTPException(400, "Please upload a PDF file.")

        pdf_data = await file.read()

        if not pdf_data:
            raise HTTPException(400, "Uploaded PDF is empty.")

        if not pdf_data.startswith(b"%PDF-"):
            raise HTTPException(400, "Invalid PDF file.")

        with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as f:
            f.write(pdf_data)
            pdf_path = f.name

        result = extract_pdf_tables(pdf_path)

        if not isinstance(result, dict):
            raise ValueError("Extractor must return a dictionary.")

        tables = result.get("tables")

        if not isinstance(tables, list) or not tables:
            raise ValueError("No transaction tables found.")

        with tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx") as f:
            excel_path = f.name

        excel_result = create_excel(excel_path, tables)

        if not os.path.isfile(excel_path) or os.path.getsize(excel_path) == 0:
            raise ValueError("Excel generation failed.")

        with open(excel_path, "rb") as f:
            output = BytesIO(f.read())

        output.seek(0)

        filename = os.path.splitext(os.path.basename(file.filename))[0] + ".xlsx"

        headers = {
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Total-Tables": str(excel_result["sheet_count"]),
            "X-Total-Rows": str(result.get("total_rows", 0)),
            "X-Total-Pages": str(result.get("page_count", 0))
        }

        return StreamingResponse(
            output,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers=headers
        )

    except HTTPException:
        raise

    except Exception as error:
        import traceback
        traceback.print_exc()
        raise HTTPException(
            status_code=500,
            detail=f"Conversion failed: {str(error)}"
        )

    finally:
        for path in (pdf_path, excel_path):
            if path and os.path.exists(path):
                try:
                    os.remove(path)
                except OSError:
                    pass
