#!/usr/bin/env python3
"""Add links and a print-safe vector QR to the approved Colorea artwork.

Run: python scripts/add-coloring-pdf-links.py assets/colorea
Requires PyMuPDF, ReportLab and Pillow. The input PDFs remain the illustration
masters: the script only adds link annotations and prints the QR in the footer.
"""
import argparse
import io
from pathlib import Path

import pymupdf as pdf
from PIL import Image
from reportlab.graphics.barcode.qrencoder import QRCode, QRErrorCorrectLevel

HOME = "https://mandarinita.art/"
ACTIVITIES = "https://mandarinita.art/colorea"
ACTIVITIES_SHEETS = ("mandarina", "carita")
PAPER_SIZES = ("carta", "a4")


def pad(rect, points):
    return pdf.Rect(rect.x0 - points, rect.y0 - points, rect.x1 + points, rect.y1 + points)


def link(page, uri, bounds):
    page.insert_link({"kind": pdf.LINK_URI, "from": bounds, "uri": uri})


def add_links_and_qr(path):
    with pdf.open(path) as doc:
        assert len(doc) == 1, path
        page = doc[0]
        links = page.get_links()
        if links:
            assert sorted(item.get("uri") for item in links) == [HOME, HOME, ACTIVITIES], path
            return

        web_text, = page.search_for("mandarinita.art")
        assert web_text.y0 > page.rect.height - 70, path

        # The official monochrome wordmark is drawn as paths above the heading.
        logo = pdf.Rect()
        for item in page.get_drawings():
            rect = item["rect"]
            if not rect.is_empty and 28 < rect.y0 < rect.y1 < 90 and 30 < rect.x0 < rect.x1 < 185:
                logo |= rect
        assert 85 < logo.width < 135 and 24 < logo.height < 50, path

        qr = QRCode(None, QRErrorCorrectLevel.M)
        qr.addData(ACTIVITIES)
        qr.make()
        count = qr.getModuleCount()
        module = 2
        quiet = 4 * module
        width = count * module + 2 * quiet
        right = round(web_text.x1)
        bottom = round(page.rect.height) - 60
        box = pdf.Rect(right - width, bottom - width, right, bottom)
        page.draw_rect(box, color=None, fill=(1, 1, 1))

        # One fill operation for the vector QR. No ink-hungry background on paper.
        shape = page.new_shape()
        for row in range(count):
            for col in range(count):
                if qr.isDark(row, col):
                    x = box.x0 + quiet + col * module
                    y = box.y0 + quiet + row * module
                    shape.draw_rect(pdf.Rect(x, y, x + module, y + module))
        shape.finish(color=None, fill=(0, 0, 0))
        shape.commit()
        link(page, HOME, pad(logo, 3))
        link(page, HOME, pad(web_text, 3))
        link(page, ACTIVITIES, box)
        data = doc.tobytes(garbage=4, deflate=True)
    path.write_bytes(data)


def refresh_thumbnail(carta, output):
    with pdf.open(carta) as doc:
        image = doc[0].get_pixmap(matrix=pdf.Matrix(0.782, 0.782), alpha=False)
        with Image.open(io.BytesIO(image.tobytes("png"))) as preview:
            preview.save(output, "WEBP", quality=86, method=6)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("assets", type=Path)
    args = parser.parse_args()
    for name in ACTIVITIES_SHEETS:
        for size in PAPER_SIZES:
            add_links_and_qr(args.assets / f"{name}-{size}.pdf")
        refresh_thumbnail(args.assets / f"{name}-carta.pdf", args.assets / f"{name}-preview.webp")


if __name__ == "__main__":
    main()
