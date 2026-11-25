# Text index of reference PDFs

Machine-extracted text (`pdftotext -layout`) of the PDFs in `core_mechanics/`
and `ship_structures/`, one `.txt` per PDF. Each page begins with a marker:

```
=== PDF page N of M | <relative path to the PDF> ===
```

Use these files to **search** (e.g. for "effective breadth", "Schade",
"clamped") and to find the PDF page. Then **read the PDF page itself** before
quoting or citing it. The Faulkner reports are scanned documents, so their text
extraction is imperfect, especially equations.

Licensed textbooks added later are not indexed automatically. If a PDF
text-extraction tool is available, generate an index file the same way; if not,
read the PDF pages directly.
