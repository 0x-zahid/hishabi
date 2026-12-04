"""In-memory export service for PDF and Excel reports.

Owner: Azaz (Student ID: 237). Module 3.
Complies with PROJECT_RULES.md:
"Never write to a file on the server's disk. Generate reports in memory and stream them."

Libraries:
- reportlab for PDF generation (in-memory BytesIO buffer)
- openpyxl for Excel spreadsheet generation (in-memory BytesIO buffer)
"""

import json
import os
import re
from io import BytesIO
from typing import Any
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


# ---------------------------------------------------------------------------
# PDF Generation Helpers
# ---------------------------------------------------------------------------


def _build_pdf_doc(title: str, subtitle: str, table_data: list[list[str]]) -> bytes:
    """Render a clean in-memory PDF document using ReportLab."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36,
    )
    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "DocTitle",
        parent=styles["Heading1"],
        fontSize=18,
        leading=22,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "DocSubtitle",
        parent=styles["Normal"],
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#64748b"),
        spaceAfter=14,
    )

    elements = [
        Paragraph(title, title_style),
        Paragraph(subtitle, sub_style),
        Spacer(1, 10),
    ]

    # Build Table
    t = Table(table_data, hAlign="LEFT")
    t.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ])
    )
    elements.append(t)

    doc.build(elements)
    buffer.seek(0)
    return buffer.getvalue()


# ---------------------------------------------------------------------------
# Excel Generation Helpers
# ---------------------------------------------------------------------------


def _build_excel_doc(
    sheet_title: str, headers: list[str], rows: list[list[Any]]
) -> bytes:
    """Render a clean in-memory Excel workbook using openpyxl."""
    wb = Workbook()
    ws = wb.active
    ws.title = sheet_title[:31]

    header_font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
    header_fill = PatternFill(
        start_color="1E293B", end_color="1E293B", fill_type="solid"
    )
    regular_font = Font(name="Arial", size=10)

    # Write headers
    ws.append(headers)
    for col_num in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_num)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")

    # Write rows
    for row in rows:
        ws.append(row)
        for col_num in range(1, len(row) + 1):
            cell = ws.cell(row=ws.max_row, column=col_num)
            cell.font = regular_font

    # Adjust column widths
    for col in ws.columns:
        max_len = max(len(str(cell.value or "")) for cell in col)
        col_letter = col[0].column_letter
        ws.column_dimensions[col_letter].width = max(max_len + 4, 12)

    buffer = BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return buffer.getvalue()


# ---------------------------------------------------------------------------
# Export Generators per Report Type
# ---------------------------------------------------------------------------


def export_daily_report(data: dict[str, Any], fmt: str) -> tuple[bytes, str, str]:
    """Export daily sales report as PDF or XLSX."""
    title = f"Daily Sales Report - {data['date']}"
    filename = f"daily_sales_{data['date']}.{fmt}"

    if fmt == "pdf":
        sub = f"Generated on {data['date']} · Hishabi Management System"
        table_data = [
            ["Metric", "Value"],
            ["Total Sales Amount", f"BDT {data['total_sales_amount']}"],
            ["Sales Count", str(data["sales_count"])],
            ["Total Profit", f"BDT {data['total_profit']}"],
            ["Cash Sales Amount", f"BDT {data['cash_sales_amount']}"],
            ["Credit Sales Amount", f"BDT {data['credit_sales_amount']}"],
        ]
        content = _build_pdf_doc(title, sub, table_data)
        media_type = "application/pdf"
    else:
        headers = ["Metric", "Value"]
        rows = [
            ["Report Date", str(data["date"])],
            ["Total Sales Amount (BDT)", float(data["total_sales_amount"])],
            ["Sales Count", data["sales_count"]],
            ["Total Profit (BDT)", float(data["total_profit"])],
            ["Cash Sales Amount (BDT)", float(data["cash_sales_amount"])],
            ["Credit Sales Amount (BDT)", float(data["credit_sales_amount"])],
        ]
        content = _build_excel_doc("Daily Sales", headers, rows)
        media_type = (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )

    return content, filename, media_type


def export_monthly_report(data: dict[str, Any], fmt: str) -> tuple[bytes, str, str]:
    """Export monthly sales report as PDF or XLSX."""
    period = f"{data['year']}-{data['month']:02d}"
    title = f"Monthly Sales Report - {period}"
    filename = f"monthly_sales_{period}.{fmt}"

    if fmt == "pdf":
        sub = f"Aggregated for Month {period} · Total: BDT {data['total_sales_amount']} · Profit: BDT {data['total_profit']}"
        table_data = [["Date", "Sales Count", "Total Amount (BDT)", "Profit (BDT)"]]
        for d in data.get("days", []):
            table_data.append([
                str(d["date"]),
                str(d["sales_count"]),
                str(d["total_sales_amount"]),
                str(d["total_profit"]),
            ])
        content = _build_pdf_doc(title, sub, table_data)
        media_type = "application/pdf"
    else:
        headers = ["Date", "Sales Count", "Total Sales Amount (BDT)", "Profit (BDT)"]
        rows = []
        for d in data.get("days", []):
            rows.append([
                str(d["date"]),
                d["sales_count"],
                float(d["total_sales_amount"]),
                float(d["total_profit"]),
            ])
        content = _build_excel_doc(f"Month_{period}", headers, rows)
        media_type = (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )

    return content, filename, media_type


def export_due_report(data: dict[str, Any], fmt: str) -> tuple[bytes, str, str]:
    """Export customer dues report as PDF or XLSX."""
    title = "Customer Dues Report"
    filename = f"customer_dues_report.{fmt}"

    if fmt == "pdf":
        sub = f"Total Dues: BDT {data['total_due_amount']} across {data['customer_count']} customers"
        table_data = [["Customer", "Phone", "Total Sales", "Total Paid", "Current Due"]]
        for c in data.get("customers", []):
            table_data.append([
                c["customer_name"],
                c.get("phone") or "-",
                f"BDT {c['total_sales']}",
                f"BDT {c['total_paid']}",
                f"BDT {c['current_due']}",
            ])
        content = _build_pdf_doc(title, sub, table_data)
        media_type = "application/pdf"
    else:
        headers = [
            "Customer ID",
            "Customer Name",
            "Phone",
            "Total Sales (BDT)",
            "Total Paid (BDT)",
            "Current Due (BDT)",
        ]
        rows = []
        for c in data.get("customers", []):
            rows.append([
                c["customer_id"],
                c["customer_name"],
                c.get("phone") or "",
                float(c["total_sales"]),
                float(c["total_paid"]),
                float(c["current_due"]),
            ])
        content = _build_excel_doc("Customer Dues", headers, rows)
        media_type = (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )

    return content, filename, media_type


def export_profit_report(data: dict[str, Any], fmt: str) -> tuple[bytes, str, str]:
    """Export profit report as PDF or XLSX."""
    period = f"{data['start_date']}_to_{data['end_date']}"
    title = f"Profit Report ({data['start_date']} to {data['end_date']})"
    filename = f"profit_report_{period}.{fmt}"

    if fmt == "pdf":
        sub = "Gross Profit = Total Revenue - Cost of Goods Sold (COGS)"
        table_data = [
            ["Metric", "Amount (BDT)"],
            ["Total Revenue", f"BDT {data['total_revenue']}"],
            ["Cost of Goods Sold (COGS)", f"BDT {data['total_cogs']}"],
            ["Gross Profit", f"BDT {data['gross_profit']}"],
        ]
        content = _build_pdf_doc(title, sub, table_data)
        media_type = "application/pdf"
    else:
        headers = ["Metric", "Amount (BDT)"]
        rows = [
            ["Period Start", str(data["start_date"])],
            ["Period End", str(data["end_date"])],
            ["Total Revenue", float(data["total_revenue"])],
            ["Cost of Goods Sold (COGS)", float(data["total_cogs"])],
            ["Gross Profit", float(data["gross_profit"])],
        ]
        content = _build_excel_doc("Profit Report", headers, rows)
        media_type = (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )

    return content, filename, media_type


# ---------------------------------------------------------------------------
# Audit Log Export
# ---------------------------------------------------------------------------


# Helvetica has no Bangla letters, so Bangla text (product and customer names)
# is drawn with a Bengali font when the machine has one. Correct placement of
# vowel signs such as "ি" also needs the optional uharfbuzz package.
_BENGALI_FONT_PATHS = (
    "/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf",
    "/usr/share/fonts/opentype/noto/NotoSansBengali-Regular.ttf",
    "/usr/share/fonts/noto/NotoSansBengali-Regular.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSans.ttf",
    "/Library/Fonts/NotoSansBengali-Regular.ttf",
    "C:/Windows/Fonts/Nirmala.ttf",
)
_BENGALI_RUN = re.compile(r"[\u0980-\u09FF\u200C\u200D]+")
_bengali_font: str | None = None
_bengali_font_checked = False

try:  # optional: enables proper Bangla shaping in reportlab
    import uharfbuzz  # noqa: F401

    _SHAPING = 1
except ImportError:
    _SHAPING = 0


def _get_bengali_font() -> str | None:
    """Register the first Bengali font found on this machine, once."""
    global _bengali_font, _bengali_font_checked
    if not _bengali_font_checked:
        _bengali_font_checked = True
        for path in _BENGALI_FONT_PATHS:
            if os.path.exists(path):
                try:
                    pdfmetrics.registerFont(TTFont("HishabiBengali", path))
                    _bengali_font = "HishabiBengali"
                    break
                except Exception:  # unreadable font file: try the next one
                    continue
    return _bengali_font


def _pdf_text(value: Any) -> str:
    """Escape text for a Paragraph and switch Bangla runs to a Bengali font."""
    text = escape(str(value))
    font = _get_bengali_font()
    if font:
        text = _BENGALI_RUN.sub(lambda m: f'<font name="{font}">{m.group(0)}</font>', text)
    return text


def _audit_json(value: Any) -> str:
    """Turn a before/after snapshot into compact JSON text ('' when empty)."""
    if value is None:
        return ""
    return json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)


def _audit_user(entry: dict[str, Any]) -> str:
    """Show the username, or the user id, or 'System' when no user is linked."""
    if entry.get("username"):
        return entry["username"]
    if entry.get("user_id"):
        return f"User #{entry['user_id']}"
    return "System"


def _audit_filter_text(filters: dict[str, Any]) -> str:
    """Describe the active filters in one line for the file header."""
    parts = [f"{k.replace('_', ' ')}: {v}" for k, v in filters.items() if v not in (None, "")]
    return "Filters - " + ", ".join(parts) if parts else "Filters - none (all entries)"


def _build_audit_pdf(title: str, subtitle: str, entries: list[dict[str, Any]]) -> bytes:
    """Render the audit log as a landscape PDF whose change cells wrap."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(letter),
        rightMargin=28,
        leftMargin=28,
        topMargin=28,
        bottomMargin=28,
        title=title,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "AuditTitle",
        parent=styles["Heading1"],
        fontSize=18,
        leading=22,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "AuditSubtitle",
        parent=styles["Normal"],
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#64748b"),
    )
    cell_style = ParagraphStyle(
        "AuditCell", parent=styles["Normal"], fontSize=7.5, leading=9.5, shaping=_SHAPING
    )
    mono_style = ParagraphStyle(
        "AuditMono", parent=cell_style, fontName="Courier", fontSize=6.5, leading=8.5
    )

    def p(text: Any, style: ParagraphStyle = cell_style) -> Paragraph:
        return Paragraph(_pdf_text(text) if text not in (None, "") else "-", style)

    header = ["ID", "Date & Time", "User", "Action", "Entity", "IP Address", "Before", "After"]
    table_data: list[list[Any]] = [header]
    for e in entries:
        table_data.append([
            p(e["id"]),
            p(e["created_at"].strftime("%Y-%m-%d %H:%M:%S")),
            p(_audit_user(e)),
            p(e.get("action")),
            p(f"{e.get('entity_type') or '-'} #{e['entity_id']}" if e.get("entity_id") else e.get("entity_type")),
            p(e.get("ip_address")),
            p(_audit_json(e.get("old_value")), mono_style),
            p(_audit_json(e.get("new_value")), mono_style),
        ])
    if not entries:
        table_data.append([p("No audit entries match these filters.")] + [""] * 7)

    t = Table(
        table_data,
        colWidths=[34, 72, 70, 60, 80, 62, 179, 179],
        repeatRows=1,
        hAlign="LEFT",
    )
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 8),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
    ]
    if not entries:
        style.append(("SPAN", (0, 1), (-1, 1)))
    t.setStyle(TableStyle(style))

    doc.build([Paragraph(title, title_style), Paragraph(subtitle, sub_style), Spacer(1, 10), t])
    buffer.seek(0)
    return buffer.getvalue()


def export_audit_logs(
    entries: list[dict[str, Any]],
    total: int,
    filters: dict[str, Any],
    generated_at: Any,
    fmt: str,
) -> tuple[bytes, str, str]:
    """Export audit log entries as PDF or XLSX.

    ``entries`` must already be sanitized (no passwords or tokens).
    ``total`` is the full match count; when it is larger than the number of
    entries, the file says it was truncated.
    """
    stamp = generated_at.strftime("%Y%m%d_%H%M%S")
    filename = f"audit_log_{stamp}.{fmt}"
    title = "System Audit Log"

    count_text = f"{len(entries)} entries"
    if total > len(entries):
        count_text = f"Showing newest {len(entries)} of {total} entries (narrow the filters to export the rest)"
    subtitle = (
        f"Generated {generated_at.strftime('%Y-%m-%d %H:%M:%S')} · Hishabi Management System"
        f"<br/>{escape(_audit_filter_text(filters))} · {escape(count_text)}"
    )

    if fmt == "pdf":
        content = _build_audit_pdf(title, subtitle, entries)
        media_type = "application/pdf"
    else:
        headers = [
            "ID",
            "Date & Time",
            "User ID",
            "Username",
            "Action",
            "Entity Type",
            "Entity ID",
            "IP Address",
            "Before (old_value)",
            "After (new_value)",
        ]
        rows = [
            [
                e["id"],
                e["created_at"],
                e.get("user_id"),
                e.get("username") or "",
                e.get("action") or "",
                e.get("entity_type") or "",
                e.get("entity_id"),
                e.get("ip_address") or "",
                _audit_json(e.get("old_value")),
                _audit_json(e.get("new_value")),
            ]
            for e in entries
        ]
        content = _build_audit_excel(headers, rows, filters, count_text)
        media_type = (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )

    return content, filename, media_type


def _build_audit_excel(
    headers: list[str], rows: list[list[Any]], filters: dict[str, Any], count_text: str
) -> bytes:
    """Build the audit workbook: an entries sheet plus a short info sheet."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Audit Log"

    header_font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    regular_font = Font(name="Arial", size=10)
    wrap_top = Alignment(wrap_text=True, vertical="top")

    ws.append(headers)
    for cell in ws[1]:
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")

    for row in rows:
        ws.append(row)
        for cell in ws[ws.max_row]:
            cell.font = regular_font
            cell.alignment = Alignment(vertical="top")
        ws.cell(row=ws.max_row, column=2).number_format = "yyyy-mm-dd hh:mm:ss"
        ws.cell(row=ws.max_row, column=9).alignment = wrap_top
        ws.cell(row=ws.max_row, column=10).alignment = wrap_top

    widths = [8, 21, 9, 16, 16, 16, 10, 16, 60, 60]
    for idx, width in enumerate(widths, start=1):
        ws.column_dimensions[ws.cell(row=1, column=idx).column_letter].width = width
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions

    info = wb.create_sheet("Export Info")
    info.append(["Hishabi System Audit Log"])
    info.append([_audit_filter_text(filters)])
    info.append([count_text])
    info.append(["Passwords, tokens and secrets are removed from every snapshot."])
    info["A1"].font = Font(name="Arial", size=12, bold=True)
    info.column_dimensions["A"].width = 80

    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()
