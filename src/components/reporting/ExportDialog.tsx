"use client";

import { apiFetch } from "@/lib/api-client";

import { useEffect, useState } from "react";
import { Icons } from "@/lib/icons";
import { notifyError } from "@/lib/notify";

export type ExportColumn = { key: string; label: string; width?: number };
export type ExportRow = Record<string, string | number>;
export type ExportExplanation = { topic: string; description: string; formula: string };
type Format = "pdf" | "xlsx" | "pptx" | "docx";
type Orientation = "auto" | "portrait" | "landscape";
type VectorNode = { id: number; x: number; y: number; width: number; height: number; type: string; lines: string[]; label: string };
type VectorEdge = { from: number; to: number; points: { x: number; y: number }[]; arrow: { x: number; y: number; angle: number } | null };
type VectorDiagram = { nodes: VectorNode[]; edges: VectorEdge[]; width: number; height: number; minX: number; minY: number };

type Props = {
  title: string;
  subtitle: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  buttonLabel?: string;
  captureSelector?: string;
  explanation?: ExportExplanation[];
};

export default function ExportDialog({ title, subtitle, columns, rows, buttonLabel = "Export report", captureSelector, explanation = [] }: Props) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<Format>("pdf");
  const [moduleId, setModuleId] = useState(title.toLowerCase().includes("weibull") ? "01WBL" : title.toLowerCase().includes("217") ? "01217F" : title.toLowerCase().includes("fmeca") || title.toLowerCase().includes("fmea") ? "01FMCA" : title.toLowerCase().includes("fault") ? "01FTA" : title.toLowerCase().includes("block") ? "01RBD" : "01");
  const [project, setProject] = useState("GMRC");
  const [author, setAuthor] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [orientation, setOrientation] = useState<Orientation>("auto");
  const [fitToPage, setFitToPage] = useState(true);
  const [includeExplanation, setIncludeExplanation] = useState(false);
  const generatedAt = new Date();
  const dateLabel = generatedAt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const safeName = `${moduleId.trim() || "01"}_${project.trim() || "RAMSport"}`.replace(/[<>:"/\\|?*]+/g, "-").replace(/\s+/g, "_");
  const documentMeta = [project, author, dateLabel].filter(value => value.trim()).join("  |  ");

  useEffect(() => {
    if (!open || !captureSelector) { setPreviewImage(null); return; }
    let active = true;
    setPreviewLoading(true);
    Promise.resolve().then(() => { const vector = collectVectorDiagram(); return vector ? svgDataUrl(vector) : captureWorkspace(); }).then(image => { if (active) setPreviewImage(image); }).catch(() => { if (active) { setPreviewImage(null); notifyError("Preview is unavailable for the current diagram.", "You can still adjust the report details or add diagram content and try again."); } }).finally(() => { if (active) setPreviewLoading(false); });
    return () => { active = false; };
  }, [open, captureSelector]);

  async function captureWorkspace() {
    if (!captureSelector) return null;
    const element = document.querySelector<HTMLElement>(captureSelector);
    if (!element) return null;
    const { toPng } = await import("html-to-image");
    return toPng(element, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: true, style: { backgroundImage: "none", backgroundColor: "#ffffff" } });
  }

  async function imageDimensions(dataUrl: string) {
    return new Promise<{ width: number; height: number }>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = reject;
      image.src = dataUrl;
    });
  }

  function escapeXml(value: string) { return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;"); }

  function diagramSvg(vector: VectorDiagram) {
    const padding = 28, minX = vector.minX - padding, minY = vector.minY - padding;
    const width = vector.width + padding * 2, height = vector.height + padding * 2;
    const edges = vector.edges.map(edge => `<g><polyline points="${edge.points.map(point => `${point.x},${point.y}`).join(" ")}" fill="none" stroke="#305269" stroke-width="2.2" stroke-linejoin="round"/>${edge.arrow ? `<polygon points="-6,-4 6,0 -6,4" fill="#305269" transform="translate(${edge.arrow.x} ${edge.arrow.y}) rotate(${edge.arrow.angle})"/>` : ""}</g>`).join("");
    const nodes = vector.nodes.map(node => {
      const x = node.x, y = node.y, width = node.width, height = node.height;
      let shape = `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="3" fill="#fff" stroke="#31566f" stroke-width="1.5"/><path d="M${x} ${y + 31}H${x + width}" stroke="#c5d3dd"/>`;
      if (node.type === "event basic") shape = `<ellipse cx="${x + width / 2}" cy="${y + height / 2}" rx="${width / 2}" ry="${height / 2}" fill="#fff" stroke="#31566f" stroke-width="1.5"/>`;
      if (node.type === "gate and") shape = `<path d="M${x + 4} ${y + height - 4}H${x + width - 4}V${y + height * .5}C${x + width - 4} ${y + height * .22},${x + width * .72} ${y + 4},${x + width / 2} ${y + 4}S${x + 4} ${y + height * .22},${x + 4} ${y + height * .5}Z" fill="#fff" stroke="#31566f" stroke-width="1.5"/>`;
      if (node.type === "gate or" || node.type === "gate xor") shape = `<path d="M${x + 5} ${y + height - 4}Q${x + width / 2} ${y + height - 15},${x + width - 5} ${y + height - 4}Q${x + width - 8} ${y + height * .35},${x + width / 2} ${y + 4}Q${x + 8} ${y + height * .35},${x + 5} ${y + height - 4}Z" fill="#fff" stroke="#31566f" stroke-width="1.5"/>${node.type === "gate xor" ? `<path d="M${x + 8} ${y + height - 1}Q${x + width / 2} ${y + height - 12},${x + width - 8} ${y + height - 1}" fill="none" stroke="#31566f" stroke-width="1.5"/>` : ""}`;
      if (node.type === "gate not") shape = `<path d="M${x + 5} ${y + height - 4}H${x + width - 5}L${x + width / 2} ${y + 10}Z" fill="#fff" stroke="#31566f" stroke-width="1.5"/><circle cx="${x + width / 2}" cy="${y + 5}" r="4" fill="#fff" stroke="#31566f" stroke-width="1.5"/>`;
      const text = node.lines.slice(0, 2).map((line, index) => `<text x="${node.x + node.width / 2}" y="${node.y + 19 + index * 16}" text-anchor="middle" font-family="Aptos,Arial,sans-serif" font-size="${index === 0 ? 11 : 9}" font-weight="${index === 0 ? 600 : 500}" fill="#18384e">${escapeXml(line.slice(0, 32))}</text>`).join("");
      const label = node.label ? `<text x="${node.x + node.width / 2}" y="${node.y + node.height + 17}" text-anchor="middle" font-family="Aptos,Arial,sans-serif" font-size="12" font-weight="600" fill="#233f54">${escapeXml(node.label)}</text>` : "";
      return `<g>${shape}${text}${label}</g>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}"><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#fff"/>${edges}${nodes}</svg>`;
  }

  function svgDataUrl(vector: VectorDiagram) { return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(diagramSvg(vector))))}`; }

  async function renderDiagramPng(vector: VectorDiagram, targetWidth = 1800) {
    const source = svgDataUrl(vector), ratio = vector.height / vector.width;
    const image = new Image(); image.src = source; await image.decode();
    const canvas = document.createElement("canvas"); canvas.width = targetWidth; canvas.height = Math.max(240, Math.round(targetWidth * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The diagram canvas could not be created.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png", 1);
  }

  function dataUrlBytes(dataUrl: string) {
    const binary = atob(dataUrl.split(",")[1] ?? "");
    return Uint8Array.from(binary, character => character.charCodeAt(0));
  }

  function pathPoints(path: string) {
    const tokens = path.match(/[MLHV]|-?\d+(?:\.\d+)?/g) ?? [];
    const points: { x: number; y: number }[] = [];
    let index = 0, x = 0, y = 0, command = "";
    while (index < tokens.length) {
      if (/^[MLHV]$/.test(tokens[index])) command = tokens[index++];
      if (command === "M" || command === "L") { x = Number(tokens[index++]); y = Number(tokens[index++]); points.push({ x, y }); }
      else if (command === "H") { x = Number(tokens[index++]); points.push({ x, y }); }
      else if (command === "V") { y = Number(tokens[index++]); points.push({ x, y }); }
      else index += 1;
    }
    return points;
  }

  function middleArrow(points: { x: number; y: number }[]) {
    const internal = points.slice(1).map((second, index) => ({ first: points[index], second, index, length: Math.abs(second.x - points[index].x) + Math.abs(second.y - points[index].y) })).filter(segment => segment.length >= 24 && segment.index > 0 && segment.index < points.length - 2);
    const candidates = internal.length ? internal : points.slice(1).map((second, index) => ({ first: points[index], second, index, length: Math.abs(second.x - points[index].x) + Math.abs(second.y - points[index].y) })).filter(segment => segment.length >= 24);
    const segment = candidates.sort((first, second) => second.length - first.length)[0];
    if (!segment) return null;
    return { x: (segment.first.x + segment.second.x) / 2, y: (segment.first.y + segment.second.y) / 2, angle: Math.atan2(segment.second.y - segment.first.y, segment.second.x - segment.first.x) * 180 / Math.PI };
  }

  function collectVectorDiagram(): VectorDiagram | null {
    if (!captureSelector) return null;
    const canvas = document.querySelector<HTMLElement>(captureSelector); if (!canvas) return null;
    const nodes = [...canvas.querySelectorAll<HTMLElement>("[data-export-node]")].map(node => {
      const label = node.querySelector<HTMLElement>(".component-name")?.innerText.trim() ?? "";
      return { id: Number(node.dataset.exportId), x: node.offsetLeft, y: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight, type: node.dataset.exportType ?? "block", lines: node.innerText.split("\n").map(line => line.trim()).filter(line => Boolean(line) && line !== label).slice(0, 2), label };
    });
    const edges = [...canvas.querySelectorAll<SVGPathElement>("[data-export-edge]")].map(path => { const points = pathPoints(path.getAttribute("d") ?? ""); return { from: Number(path.dataset.exportFrom), to: Number(path.dataset.exportTo), points, arrow: middleArrow(points) }; }).filter(edge => edge.points.length > 1);
    if (!nodes.length) return null;
    const allX = [...nodes.flatMap(node => [node.x, node.x + node.width]), ...edges.flatMap(edge => edge.points.map(point => point.x))];
    const allY = [...nodes.flatMap(node => [node.y, node.y + node.height + (node.label ? 22 : 0)]), ...edges.flatMap(edge => edge.points.map(point => point.y))];
    const minX = Math.min(...allX), minY = Math.min(...allY), maxX = Math.max(...allX), maxY = Math.max(...allY);
    return { nodes, edges, minX, minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  }

  function resolvedOrientation(diagram: VectorDiagram | null): "portrait" | "landscape" {
    if (orientation !== "auto") return orientation;
    if (diagram && diagram.width / diagram.height > 1.1) return "landscape";
    return columns.length > 6 ? "landscape" : "portrait";
  }

  function flowExplanation(diagram: VectorDiagram | null): ExportExplanation[] {
    if (!diagram) return [];
    const rowByReference = new Map(rows.map(row => [String(row.reference), row]));
    const nodeName = (id: number) => diagram.nodes.find(node => node.id === id)?.lines[0] ?? `Block ${id}`;
    const isFaultTree = title.toLowerCase().includes("fault");
    return diagram.edges.map((edge, index) => {
      const from = nodeName(edge.from), to = nodeName(edge.to);
      const target = diagram.nodes.find(node => node.id === edge.to);
      if (isFaultTree) {
        const logic = target?.type.startsWith("gate ") ? target.type.replace("gate ", "").toUpperCase() : "event transfer";
        const formula = target?.type === "gate and" ? "Q = — Qi" : target?.type === "gate or" ? "Q = 1 — ×(1 — Qi)" : target?.type === "gate xor" ? "Q = ×[Qi ×(1 — Qj)]" : target?.type === "gate not" ? "Q = 1 — Q1" : "Qout = Qin";
        return { topic: `Logic step ${index + 1}: ${from} — ${to}`, description: `${from} is an input to ${to}. The receiving symbol applies ${logic} logic.`, formula };
      }
      const fromAvailability = Number(String(rowByReference.get(from)?.availability ?? "0").replace("%", "")) / 100;
      const toAvailability = Number(String(rowByReference.get(to)?.availability ?? "0").replace("%", "")) / 100;
      const output = fromAvailability && toAvailability ? fromAvailability * toAvailability : 0;
      return { topic: `Step ${index + 1}: ${from} — ${to}`, description: `${from} feeds ${to} through the drawn connection. The intermediate series result is ${output ? `${(output * 100).toFixed(6)}%` : "calculated from the registered values"}.`, formula: `A(${from}→${to}) = A(${from}) × A(${to})` };
    });
  }

  function completeExplanation(diagram: VectorDiagram | null = null) {
    const transferPages = rows.length > 8 ? [{ topic: "Transfer references", description: `Large fault tree continuation references T1×T{Math.ceil(rows.length / 8) - 1} are used when the diagram is divided across A4 pages. Each matching transfer reference continues the same logical branch.`, formula: "Transfer reference only — logic is unchanged" }] : [];
    return explanation;
  }

  async function generate() {
    if (!moduleId.trim()) { notifyError("Enter a module or diagram ID before exporting."); return; }
    if (!project.trim()) { notifyError("Enter a project code before exporting."); return; }
    if (captureSelector && !collectVectorDiagram()) { notifyError("Add at least one block or event to the diagram before exporting."); return; }
    setBusy(true);
    try {
      if (format === "pdf") await exportPdf();
      if (format === "xlsx") await exportExcel();
      if (format === "pptx") await exportPowerPoint();
      if (format === "docx") await exportWord();
      await logReportExport();
      setOpen(false);
    } catch (reason) {
      console.error(reason);
      notifyError(`The ${format.toUpperCase()} report could not be generated.`, "Check the diagram and report details, then try again.");
    } finally {
      setBusy(false);
    }
  }

  async function exportPdf() {
    const { jsPDF } = await import("jspdf");
    const vector = collectVectorDiagram();
    const diagram = vector ? null : await captureWorkspace();
    const document = new jsPDF({ orientation: resolvedOrientation(vector), unit: "mm", format: "a4", compress: true });
    const pageWidth = document.internal.pageSize.getWidth();
    const pageHeight = document.internal.pageSize.getHeight();
    document.setFillColor(9, 21, 38);
    document.rect(0, 0, pageWidth, 28, "F");
    document.setFillColor(0, 166, 189);
    document.rect(0, 28, pageWidth, 2, "F");
    document.setTextColor(255);
    document.setFont("helvetica", "bold");
    document.setFontSize(16);
    document.text("RAMSport", 12, 12);
    document.setFontSize(12);
    document.text(title, 12, 22);
    document.setFont("helvetica", "normal");
    document.setFontSize(7);
    document.text(documentMeta, pageWidth - 12, 20, { align: "right" });
    let tableStart = 37;
    if (vector) {
      const availableWidth = pageWidth - 22, availableHeight = pageHeight - 112;
      const scale = Math.min(availableWidth / vector.width, availableHeight / vector.height, vector.nodes.length <= 3 ? .14 : .12);
      const offsetX = 11 + (availableWidth - vector.width * scale) / 2;
      const offsetY = 36;
      document.setDrawColor(48, 82, 105); document.setLineWidth(.45);
      for (const edge of vector.edges) for (let index = 1; index < edge.points.length; index += 1) {
        const from = edge.points[index - 1], to = edge.points[index];
        document.line(offsetX + (from.x - vector.minX) * scale, offsetY + (from.y - vector.minY) * scale, offsetX + (to.x - vector.minX) * scale, offsetY + (to.y - vector.minY) * scale);
      }
      document.setFillColor(48, 82, 105);
      for (const edge of vector.edges) if (edge.arrow) {
        const centerX = offsetX + (edge.arrow.x - vector.minX) * scale, centerY = offsetY + (edge.arrow.y - vector.minY) * scale;
        const radians = edge.arrow.angle * Math.PI / 180, directionX = Math.cos(radians), directionY = Math.sin(radians), normalX = -directionY, normalY = directionX, size = 1.7;
        document.triangle(centerX + directionX * size, centerY + directionY * size, centerX - directionX * size - normalX * size * .7, centerY - directionY * size - normalY * size * .7, centerX - directionX * size + normalX * size * .7, centerY - directionY * size + normalY * size * .7, "F");
      }
      for (const node of vector.nodes) {
        const x = offsetX + (node.x - vector.minX) * scale, y = offsetY + (node.y - vector.minY) * scale, width = node.width * scale, height = node.height * scale;
        document.setFillColor(255, 255, 255); document.setDrawColor(49, 86, 111);
        if (node.type === "event basic") document.circle(x + width / 2, y + height / 2, Math.min(width, height) / 2, "FD");
        else if (node.type.startsWith("gate ")) document.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, "FD");
        else document.rect(x, y, width, height, "FD");
        document.setTextColor(25, 55, 74); document.setFontSize(Math.max(7, Math.min(10, height * 1.45)));
        node.lines.slice(0, 2).forEach((line, index) => document.text(line.slice(0, 30), x + width / 2, y + 4 + index * 3.2, { align: "center", maxWidth: Math.max(8, width - 3) }));
        if (node.label) { document.setFont("helvetica", "bold"); document.setFontSize(Math.max(7, Math.min(9, height * 1.2))); document.text(node.label.slice(0, 48), x + width / 2, y + height + 4, { align: "center", maxWidth: Math.max(12, width + 8) }); document.setFont("helvetica", "normal"); }
      }
      tableStart = Math.min(pageHeight - 55, offsetY + vector.height * scale + 7);
      const { default: autoTable } = await import("jspdf-autotable");
      autoTable(document, { startY: tableStart, head: [columns.map(column => column.label)], body: rows.map(row => columns.map(column => String(row[column.key] ?? ""))), theme: "grid", margin: { left: 8, right: 8 }, tableWidth: "auto", styles: { fontSize: columns.length > 10 ? 4.4 : 6.5, cellPadding: columns.length > 10 ? .75 : 1.5, lineColor: [218, 225, 232], lineWidth: .2, textColor: [34, 51, 68], overflow: "linebreak", valign: "middle" }, headStyles: { fillColor: [16, 52, 72], textColor: [255, 255, 255], fontStyle: "bold", halign: "center" }, columnStyles: columns.length > 10 ? { 0: { cellWidth: 34 } } : undefined });
    } else if (diagram) {
      const dimensions = await imageDimensions(diagram);
      const availableWidth = pageWidth - 20;
      const availableHeight = pageHeight - 105;
      const scale = Math.min(availableWidth / dimensions.width, availableHeight / dimensions.height);
      const width = dimensions.width * scale;
      const height = dimensions.height * scale;
      document.addImage(diagram, "PNG", (pageWidth - width) / 2, 35, width, height, undefined, "FAST");
      const { default: autoTable } = await import("jspdf-autotable");
      autoTable(document, { startY: 39 + height, head: [columns.map(column => column.label)], body: rows.map(row => columns.map(column => String(row[column.key] ?? ""))), theme: "grid", margin: { left: 8, right: 8 }, styles: { fontSize: columns.length > 10 ? 4.4 : 6.5, cellPadding: columns.length > 10 ? .75 : 1.5, lineColor: [218, 225, 232], lineWidth: .2, textColor: [34, 51, 68], overflow: "linebreak" }, headStyles: { fillColor: [16, 52, 72], textColor: [255, 255, 255], fontStyle: "bold" }, columnStyles: columns.length > 10 ? { 0: { cellWidth: 34 } } : undefined });
    } else {
      const { default: autoTable } = await import("jspdf-autotable");
      autoTable(document, {
        startY: 37,
        head: [columns.map(column => column.label)],
        body: rows.map(row => columns.map(column => String(row[column.key] ?? ""))),
        theme: "grid",
        styles: { fontSize: columns.length > 8 ? 6 : 7.5, cellPadding: 2, lineColor: [218, 225, 232], lineWidth: .2, textColor: [34, 51, 68], overflow: "linebreak" },
        headStyles: { fillColor: [16, 52, 72], textColor: [255, 255, 255], fontStyle: "bold" },
        alternateRowStyles: { fillColor: [245, 248, 250] },
      });
    }
    if (includeExplanation && completeExplanation(vector).length) {
      document.addPage("a4", resolvedOrientation(vector));
      document.setTextColor(19, 48, 67); document.setFont("helvetica", "bold"); document.setFontSize(15); document.text("Method and formula reference", 14, 20);
      const { default: autoTable } = await import("jspdf-autotable");
      autoTable(document, { startY: 28, head: [["Flow step", "Calculation explanation", "Formula"]], body: completeExplanation(vector).map(item => [item.topic, item.description, item.formula]), theme: "grid", styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak" }, headStyles: { fillColor: [16, 52, 72], textColor: [255, 255, 255] }, columnStyles: { 0: { cellWidth: 42 }, 1: { cellWidth: 93 }, 2: { cellWidth: 46 } } });
    }
    document.setFontSize(7);
    document.setTextColor(105, 120, 136);
    document.text("Engineering analysis export — verify before approved use", 10, pageHeight - 6);
    document.save(`${safeName}.pdf`);
  }

  async function exportExcel() {
    const vector = collectVectorDiagram();
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    // Start from the supplied RAMSport cover template so its artwork, print area,
    // page layout and branded cover geometry remain intact in every export.
    const templateResponse = await apiFetch("/templates/RAMSport-excel-cover-template.xlsx");
    if (!templateResponse.ok) throw new Error("The RAMSport Excel cover template could not be loaded.");
    await workbook.xlsx.load(await templateResponse.arrayBuffer());
    workbook.creator = author; workbook.company = "RAMSport"; workbook.title = title; workbook.subject = subtitle; workbook.created = generatedAt;
    const moduleSheetName = title.toLowerCase().includes("fault") ? "FTA Results" : title.toLowerCase().includes("block") ? "RBD Results" : title.toLowerCase().includes("lcc") && title.toLowerCase().includes("pm") ? "LCC PM Results" : title.toLowerCase().includes("lcc") ? "LCC CM Results" : "Analysis Results";
    const navy = "FF091526", teal = "FF008A9E", blue = "FF103448", line = "FFD5E0E7", pale = "FFF3F7F9";
    const setupSheet = (sheet: any) => {
      sheet.views = [{ showGridLines: false }];
      sheet.pageSetup = { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: .35, right: .35, top: .45, bottom: .45, header: .15, footer: .15 } };
      for (let index = 1; index <= 8; index += 1) sheet.getColumn(index).width = index === 1 ? 4 : index === 2 ? 23 : 16;
    };
    const sectionTitle = (sheet: any, row: number, label: string) => {
      sheet.mergeCells(row, 2, row, 8); const cell = sheet.getCell(row, 2); cell.value = label; cell.font = { name: "Aptos Display", size: 12, bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: blue } }; cell.alignment = { vertical: "middle" }; sheet.getRow(row).height = 22;
    };
    const bordered = (cell: any) => { cell.border = { top: { style: "thin", color: { argb: line } }, left: { style: "thin", color: { argb: line } }, bottom: { style: "thin", color: { argb: line } }, right: { style: "thin", color: { argb: line } } }; cell.alignment = { vertical: "middle", wrapText: true }; cell.font = { name: "Aptos", size: 10, color: { argb: "FF263748" } }; };

    const cover = workbook.getWorksheet("Cover 1") ?? workbook.addWorksheet("Cover");
    cover.name = "Cover";
    setupSheet(cover);
    cover.getCell("B3").value = "RAMSport";
    cover.getCell("B5").value = title;
    cover.getCell("B7").value = subtitle;
    cover.mergeCells("B3:H3"); cover.getCell("B3").value = "RAMSport"; cover.getCell("B3").font = { name: "Aptos Display", size: 26, bold: true, color: { argb: teal } };
    cover.mergeCells("B5:H6"); cover.getCell("B5").value = title; cover.getCell("B5").font = { name: "Aptos Display", size: 25, bold: true, color: { argb: navy } }; cover.getCell("B5").alignment = { vertical: "middle" };
    cover.mergeCells("B7:H7"); cover.getCell("B7").value = subtitle; cover.getCell("B7").font = { name: "Aptos", size: 11, color: { argb: "FF526A7B" } };
    sectionTitle(cover, 10, "Document control");
    [["Project", project], ["Document number", moduleId], ["Revision", "Rev 0"], ["Status", "For review"], ["Issue date", dateLabel], ["Prepared by", author || "Not specified"]].forEach(([label, value], index) => { const row = 11 + index; cover.mergeCells(row, 2, row, 3); cover.mergeCells(row, 4, row, 8); cover.getCell(row, 2).value = label; cover.getCell(row, 4).value = value; [cover.getCell(row, 2), cover.getCell(row, 4)].forEach(bordered); cover.getCell(row, 2).font = { name: "Aptos", size: 10, bold: true, color: { argb: "FF31566F" } }; cover.getCell(row, 2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: pale } }; cover.getRow(row).height = 22; });
    sectionTitle(cover, 19, "Review and approval");
    ["Role", "Name", "Signature", "Date"].forEach((value, index) => { const cell = cover.getCell(20, index + 2); cell.value = value; cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: blue } }; cell.alignment = { horizontal: "center", vertical: "middle" }; bordered(cell); });
    ["Prepared by", "Checked by", "Approved by"].forEach((role, index) => { const row = 21 + index; cover.getCell(row, 2).value = role; for (let column = 2; column <= 5; column += 1) bordered(cover.getCell(row, column)); cover.getRow(row).height = 30; });
    sectionTitle(cover, 26, "Issue schedule");
    ["Issue", "Date", "Purpose", "Distribution"].forEach((value, index) => { const cell = cover.getCell(27, index + 2); cell.value = value; cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: blue } }; bordered(cell); });
    ["Rev 0", dateLabel, "For review", "Project team"].forEach((value, index) => { const cell = cover.getCell(28, index + 2); cell.value = value; bordered(cell); }); cover.getRow(28).height = 26;
    cover.mergeCells("B31:H31"); cover.getCell("B31").value = "Draft engineering analysis. Verify inputs, assumptions and results before approved use."; cover.getCell("B31").font = { name: "Aptos", size: 9, italic: true, color: { argb: "FF667C8D" } };

    const details = workbook.addWorksheet("Project Details"); setupSheet(details); sectionTitle(details, 2, "Project and submission details");
    [["Project name", project], ["Analysis module", title], ["Document number", moduleId], ["Document status", "For review"], ["Required approval", "Project manager and engineering authority"], ["Applicable standard", subtitle], ["Report purpose", "Formal engineering analysis submission"]].forEach(([label, value], index) => { const row = 4 + index; details.mergeCells(row, 2, row, 3); details.mergeCells(row, 4, row, 8); details.getCell(row, 2).value = label; details.getCell(row, 4).value = value; [details.getCell(row, 2), details.getCell(row, 4)].forEach(bordered); details.getCell(row, 2).font = { name: "Aptos", size: 10, bold: true, color: { argb: "FF31566F" } }; details.getCell(row, 2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: pale } }; details.getRow(row).height = 25; });

    const history = workbook.addWorksheet("Revision History"); setupSheet(history); sectionTitle(history, 2, "Revision history"); ["Revision", "Date", "Description of change", "Prepared by", "Checked by", "Approved by"].forEach((value, index) => { const cell = history.getCell(4, index + 2); cell.value = value; cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: blue } }; bordered(cell); });
    ["Rev 0", dateLabel, "Initial issue", author || "Not specified", "", ""].forEach((value, index) => { const cell = history.getCell(5, index + 2); cell.value = value; bordered(cell); }); history.getRow(5).height = 28;

    const sheet = workbook.addWorksheet(moduleSheetName, { pageSetup: { paperSize: 9, orientation: resolvedOrientation(vector), fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: .3, right: .3, top: .4, bottom: .4, header: .15, footer: .15 } } });
    const lastColumn = Math.max(1, columns.length);
    sheet.mergeCells(1, 1, 1, lastColumn); sheet.getCell(1, 1).value = `RAMSport — ${title}`;
    sheet.mergeCells(2, 1, 2, lastColumn); sheet.getCell(2, 1).value = [project, author, dateLabel].filter(value => value.trim()).join(" — ");
    sheet.getRow(1).height = 28; sheet.getRow(2).height = 20;
    sheet.getCell(1, 1).font = { name: "Aptos Display", size: 17, bold: true, color: { argb: "FFFFFFFF" } }; sheet.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF091526" } };
    sheet.getCell(2, 1).font = { name: "Aptos", size: 9, color: { argb: "FF31566F" } };
    let tableStart = 6;
    if (vector) {
      const diagramPng = await renderDiagramPng(vector, 2000);
      const imageId = workbook.addImage({ base64: diagramPng, extension: "png" });
      const imageWidth = Math.min(1120, Math.max(420, Math.round(vector.width * .9)));
      const imageHeight = Math.min(620, Math.max(220, Math.round(imageWidth * vector.height / vector.width)));
      sheet.addImage(imageId, { tl: { col: 0, row: 3 }, ext: { width: imageWidth, height: imageHeight }, editAs: "oneCell" });
      tableStart = 5 + Math.ceil(imageHeight / 20);
      for (let row = 4; row < tableStart; row += 1) sheet.getRow(row).height = 15;
    }
    const headingRow = sheet.getRow(tableStart); columns.forEach((column, index) => { const cell = headingRow.getCell(index + 1); cell.value = column.label; cell.font = { name: "Aptos", size: 9, bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF103448" } }; cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; cell.border = { bottom: { style: "thin", color: { argb: "FFCBD7E0" } } }; });
    headingRow.height = 28;
    rows.forEach((row, rowIndex) => { const excelRow = sheet.getRow(tableStart + rowIndex + 1); columns.forEach((column, columnIndex) => { const cell = excelRow.getCell(columnIndex + 1); cell.value = row[column.key] ?? ""; cell.font = { name: "Aptos", size: 9, color: { argb: "FF263748" } }; cell.alignment = { vertical: "middle", wrapText: true }; cell.border = { bottom: { style: "hair", color: { argb: "FFD9E1E8" } } }; }); excelRow.height = 22; });
    columns.forEach((column, index) => { sheet.getColumn(index + 1).width = Math.max(15, Math.min(32, (column.width ?? 18) * .75)); });
    if (includeExplanation) {
      const steps = completeExplanation(vector), start = tableStart + rows.length + 3;
      sheet.mergeCells(start, 1, start, lastColumn); sheet.getCell(start, 1).value = "Calculation flow"; sheet.getCell(start, 1).font = { bold: true, size: 12, color: { argb: "FF17394F" } };
      const explanationHeader = sheet.getRow(start + 1); ["Flow step", "Calculation explanation", "Formula"].forEach((value, index) => { const cell = explanationHeader.getCell(index + 1); cell.value = value; cell.font = { name: "Aptos", size: 9, bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF31566F" } }; cell.alignment = { wrapText: true, vertical: "middle" }; }); explanationHeader.height = 24;
      steps.forEach((item, index) => { const row = sheet.getRow(start + index + 2); row.getCell(1).value = item.topic; row.getCell(2).value = item.description; row.getCell(3).value = item.formula; for (let column = 1; column <= 3; column += 1) { row.getCell(column).font = { name: "Aptos", size: 9, color: { argb: "FF263748" } }; row.getCell(column).alignment = { wrapText: true, vertical: "top" }; row.getCell(column).border = { bottom: { style: "hair", color: { argb: "FFD9E1E8" } } }; } row.height = 38; });
    }
    const buffer = await workbook.xlsx.writeBuffer();
    downloadBlob(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${safeName}.xlsx`);
  }

  async function exportPowerPoint() {
    const PptxGenJS = (await import("pptxgenjs")).default;
    const vector = collectVectorDiagram();
    const presentation = new PptxGenJS();
    presentation.layout = "LAYOUT_WIDE";
    const page = { width: 13.333, height: 7.5 };
    presentation.author = author;
    presentation.company = "RAMSport";
    presentation.subject = subtitle;
    presentation.title = title;
    const slide = presentation.addSlide();
    slide.background = { color: "F4F7FA" };
    slide.addShape(presentation.ShapeType.rect, { x: 0, y: 0, w: page.width, h: .72, fill: { color: "091526" }, line: { color: "091526" } });
    slide.addShape(presentation.ShapeType.rect, { x: 0, y: .72, w: page.width, h: .05, fill: { color: "00A6BD" }, line: { color: "00A6BD" } });
    slide.addText("RAMSport", { x: .35, y: .13, w: 1.5, h: .25, color: "FFFFFF", fontFace: "Aptos", fontSize: 17, bold: true, margin: 0 });
    slide.addText(title, { x: 1.8, y: .14, w: Math.max(3.2, page.width - 4.9), h: .3, color: "FFFFFF", fontFace: "Aptos", fontSize: 14, bold: true, margin: 0 });
    slide.addText(`${project} — ${dateLabel}`, { x: page.width - 3.1, y: .18, w: 2.75, h: .22, color: "AFC4D0", fontFace: "Aptos", fontSize: 8, align: "right", margin: 0 });
    const diagram = vector ? null : await captureWorkspace();
    if (vector) {
      const area = { x: .35, y: 1.02, w: page.width - .7, h: page.height - 1.7 };
      const scale = Math.min(area.w / vector.width, area.h / vector.height, .014);
      const offsetX = area.x + (area.w - vector.width * scale) / 2, offsetY = area.y + (area.h - vector.height * scale) / 2;
      for (const [edgeIndex, edge] of vector.edges.entries()) {
        for (let segmentIndex = 1; segmentIndex < edge.points.length; segmentIndex += 1) {
          const from = edge.points[segmentIndex - 1], to = edge.points[segmentIndex];
          const fromX = offsetX + (from.x - vector.minX) * scale, fromY = offsetY + (from.y - vector.minY) * scale;
          const toX = offsetX + (to.x - vector.minX) * scale, toY = offsetY + (to.y - vector.minY) * scale;
          slide.addShape(presentation.ShapeType.line, { objectName: `Connector ${edgeIndex + 1}.${segmentIndex}`, x: fromX, y: fromY, w: toX - fromX, h: toY - fromY, line: { color: "305269", width: 1.4 } });
        }
        if (edge.arrow) {
          const arrowX = offsetX + (edge.arrow.x - vector.minX) * scale, arrowY = offsetY + (edge.arrow.y - vector.minY) * scale;
          slide.addShape(presentation.ShapeType.triangle, { objectName: `Flow arrow ${edgeIndex + 1}`, x: arrowX - .07, y: arrowY - .07, w: .14, h: .14, rotate: edge.arrow.angle + 90, fill: { color: "305269" }, line: { color: "305269", transparency: 100 } });
        }
      }
      for (const [nodeIndex, node] of vector.nodes.entries()) {
        const x = offsetX + (node.x - vector.minX) * scale, y = offsetY + (node.y - vector.minY) * scale, w = node.width * scale, h = node.height * scale;
        const shape = node.type === "event basic" || node.type.startsWith("gate ") ? presentation.ShapeType.ellipse : presentation.ShapeType.rect;
        slide.addShape(shape, { objectName: `RBD Block ${nodeIndex + 1}`, x, y, w, h, fill: { color: "FFFFFF" }, line: { color: "31566F", width: 1.3 } });
        slide.addText(node.lines.slice(0, 2).join("\n"), { objectName: `Diagram node text ${nodeIndex + 1}`, x: x + .03, y: y + .03, w: Math.max(.1, w - .06), h: Math.max(.1, h - .06), fontFace: "Aptos", fontSize: Math.max(7, Math.min(9, h * 12)), color: "19374A", align: "center", valign: "middle", margin: .02, fit: "shrink" });
        if (node.label) slide.addText(node.label, { x: x - .08, y: y + h + .03, w: w + .16, h: .24, fontFace: "Aptos", fontSize: Math.max(8, Math.min(10, h * 13)), bold: true, color: "233F54", align: "center", margin: 0, fit: "shrink" });
      }
    } else if (diagram) {
      const dimensions = await imageDimensions(diagram);
      const area = { x: .35, y: 1.02, w: page.width - .7, h: page.height - 1.7 };
      const scale = Math.min(area.w / dimensions.width, area.h / dimensions.height);
      const width = dimensions.width * scale;
      const height = dimensions.height * scale;
      slide.addImage({ data: diagram, x: area.x + (area.w - width) / 2, y: area.y + (area.h - height) / 2, w: width, h: height });
    } else {
      const tableRows = [
        columns.map(column => ({ text: column.label, options: { bold: true, color: "FFFFFF", fill: { color: "103448" } } })),
        ...rows.slice(0, 18).map(row => columns.map(column => ({ text: String(row[column.key] ?? "") }))),
      ];
      slide.addTable(tableRows, { x: .35, y: 1.05, w: page.width - .7, h: page.height - 1.8, border: { pt: .5, color: "D9E1E8" }, fontFace: "Aptos", fontSize: 8, color: "263748", fill: { color: "FFFFFF" }, margin: .04 });
    }
    slide.addText(vector ? "Generated by RAMSport - diagram blocks, labels and connectors are editable PowerPoint objects." : "Generated by RAMSport - diagram can be moved, resized or annotated.", { x: .35, y: page.height - .28, w: page.width - .7, h: .15, color: "718093", fontFace: "Aptos", fontSize: 7, margin: 0 });
    if (vector && rows.length) {
      const resultSlide = presentation.addSlide(); resultSlide.background = { color: "FFFFFF" };
      resultSlide.addText("Analysis Results", { x: .5, y: .35, w: 8, h: .4, fontFace: "Aptos Display", fontSize: 20, bold: true, color: "17394F", margin: 0 });
      resultSlide.addText(`${project} — ${title} — ${dateLabel}`, { x: 8.4, y: .42, w: 4.4, h: .2, fontFace: "Aptos", fontSize: 8, color: "718093", align: "right", margin: 0 });
      const resultRows = [
        columns.map(column => ({ text: column.label, options: { bold: true, color: "FFFFFF", fill: { color: "103448" } } })),
        ...rows.slice(0, 24).map(row => columns.map(column => ({ text: String(row[column.key] ?? "") }))),
      ];
      resultSlide.addTable(resultRows, { x: .5, y: 1, w: page.width - 1, h: 5.9, border: { pt: .5, color: "D9E1E8" }, fontFace: "Aptos", fontSize: 8, color: "263748", fill: { color: "FFFFFF" }, margin: .05, valign: "middle" });
    }
    if (includeExplanation && completeExplanation(vector).length) {
      const referenceItems = completeExplanation(vector);
      for (let start = 0; start < referenceItems.length; start += 8) {
        const referenceSlide = presentation.addSlide(); referenceSlide.background = { color: "FFFFFF" };
        referenceSlide.addText("Method and Formula Reference", { x: .5, y: .35, w: 12.2, h: .4, fontFace: "Aptos", fontSize: 20, bold: true, color: "17394F", margin: 0 });
        referenceSlide.addText(`Page ${Math.floor(start / 8) + 1} of ${Math.ceil(referenceItems.length / 8)}`, { x: 10.8, y: .4, w: 2, h: .2, fontFace: "Aptos", fontSize: 8, color: "718093", align: "right", margin: 0 });
        const referenceRows = [
          ["Topic", "Definition", "Formula"].map(text => ({ text, options: { bold: true, color: "FFFFFF", fill: { color: "103448" } } })),
          ...referenceItems.slice(start, start + 8).map(item => [item.topic, item.description, item.formula].map(text => ({ text }))),
        ];
        referenceSlide.addTable(referenceRows, { x: .5, y: 1, w: page.width - 1, h: 5.9, border: { pt: .6, color: "CBD7E0" }, fontFace: "Aptos", fontSize: 9, color: "263748", fill: { color: "FFFFFF" }, margin: .08, valign: "middle" });
      }
    }
    await presentation.writeFile({ fileName: `${safeName}.pptx` });
  }

  async function exportWord() {
    const { AlignmentType, Document, HeadingLevel, ImageRun, Packer, PageOrientation, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await import("docx");
    const vector = collectVectorDiagram();
    const resultSectionTitle = title.toLowerCase().includes("fault") ? "FTA Results" : title.toLowerCase().includes("block") ? "RBD Results" : title.toLowerCase().includes("lcc") && title.toLowerCase().includes("pm") ? "LCC PM Results" : title.toLowerCase().includes("lcc") ? "LCC CM Results" : "Analysis Results";
    const diagramImage = vector ? await renderDiagramPng(vector, 2400) : await captureWorkspace();
    const outputOrientation = resolvedOrientation(vector);
    const maximumImageWidth = outputOrientation === "portrait" ? 620 : 880;
    const imageWidth = vector ? Math.min(maximumImageWidth, Math.max(260, Math.round(vector.width * .75))) : maximumImageWidth;
    const imageHeight = vector ? Math.min(outputOrientation === "portrait" ? 700 : 470, Math.round(imageWidth * vector.height / vector.width)) : Math.round(imageWidth * .6);
    const explanationChildren = includeExplanation && completeExplanation(vector).length ? [
      new Paragraph({ text: "Calculation Flow and Formula Reference", heading: HeadingLevel.HEADING_1 }),
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
        new TableRow({ tableHeader: true, children: ["Flow step", "Calculation explanation", "Formula"].map(value => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: value, bold: true })] })] })) }),
        ...completeExplanation(vector).map(item => new TableRow({ children: [item.topic, item.description, item.formula].map(value => new TableCell({ children: [new Paragraph(value)] })) })),
      ] }),
    ] : [];
    const diagramRun = diagramImage ? new ImageRun(vector ? { data: dataUrlBytes(svgDataUrl(vector)), type: "svg", fallback: { data: dataUrlBytes(diagramImage), type: "png" }, transformation: { width: imageWidth, height: Math.max(120, imageHeight) } } : { data: dataUrlBytes(diagramImage), type: "png", transformation: { width: imageWidth, height: Math.max(120, imageHeight) } }) : null;
    const diagramChildren = diagramRun ? [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ children: [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 180, after: 180 }, children: [diagramRun] })] })] })] })] : [];
    const controlRow = (label: string, value: string) => new TableRow({ children: [new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: label, bold: true })] })] }), new TableCell({ children: [new Paragraph(value)] })] });
    const approvalTable = new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
      new TableRow({ tableHeader: true, children: ["Role", "Name", "Signature", "Date"].map(value => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: value, bold: true })] })] })) }),
      ...["Prepared by", "Checked by", "Approved by"].map(role => new TableRow({ children: [role, "", "", ""].map(value => new TableCell({ children: [new Paragraph(value)] })) })),
    ] });
    const controlTable = new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
      controlRow("Project", project), controlRow("Document number", moduleId), controlRow("Revision", "Rev 0"), controlRow("Status", "For review"), controlRow("Issue date", dateLabel), controlRow("Prepared by", author || "Not specified"),
    ] });
    const document = new Document({ creator: author, title, subject: subtitle, sections: [{ properties: { page: { size: { orientation: outputOrientation === "portrait" ? PageOrientation.PORTRAIT : PageOrientation.LANDSCAPE } } }, children: [
      new Paragraph({ spacing: { before: 1500 }, children: [new TextRun({ text: "RAMSPORT", bold: true, font: "Arial", color: "A4192B", size: 36 })] }),
      new Paragraph({ text: title, heading: HeadingLevel.TITLE, spacing: { before: 360, after: 180 }, style: "Title" }),
      new Paragraph({ children: [new TextRun({ text: subtitle, font: "Arial", color: "A4192B", size: 18 })], spacing: { after: 600 } }),
      new Paragraph({ text: "Document Control", heading: HeadingLevel.HEADING_1 }),
      controlTable,
      new Paragraph({ text: "Review and Approval", heading: HeadingLevel.HEADING_1, spacing: { before: 400 } }),
      approvalTable,
      new Paragraph({ text: "Issue Schedule", heading: HeadingLevel.HEADING_1, spacing: { before: 340 } }),
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
        new TableRow({ tableHeader: true, children: ["Issue", "Date", "Purpose", "Distribution"].map(value => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: value, bold: true })] })] })) }),
        new TableRow({ children: ["Rev 0", dateLabel, "For review", "Project team"].map(value => new TableCell({ children: [new Paragraph(value)] })) }),
      ] }),
      new Paragraph({ spacing: { before: 420 }, children: [new TextRun({ text: "Draft engineering analysis. Verify inputs, assumptions and results before approved use.", italics: true, color: "667C8D" })] }),
      new Paragraph({ text: "Project Details", heading: HeadingLevel.HEADING_1, pageBreakBefore: true }),
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
        controlRow("Analysis module", title), controlRow("Submission purpose", "Formal engineering analysis submission"), controlRow("Applicable standard", subtitle), controlRow("Required approval", "Project manager and engineering authority"),
      ] }),
      new Paragraph({ text: "Revision History", heading: HeadingLevel.HEADING_1, spacing: { before: 340 } }),
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
        new TableRow({ tableHeader: true, children: ["Revision", "Date", "Description", "Prepared by", "Approved by"].map(value => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: value, bold: true })] })] })) }),
        new TableRow({ children: ["Rev 0", dateLabel, "Initial issue", author || "Not specified", ""].map(value => new TableCell({ children: [new Paragraph(value)] })) }),
      ] }),
      new Paragraph({ text: resultSectionTitle, heading: HeadingLevel.HEADING_1, pageBreakBefore: true }),
      ...diagramChildren,
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
        new TableRow({ tableHeader: true, children: columns.map(column => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: column.label, bold: true })] })] })) }),
        ...rows.map(row => new TableRow({ children: columns.map(column => new TableCell({ children: [new Paragraph(String(row[column.key] ?? ""))] })) })),
      ] }),
      ...explanationChildren,
    ] }] });
    downloadBlob(await Packer.toBlob(document), `${safeName}.docx`);
  }

  async function logReportExport() {
    const fileName = `${safeName}.${format}`;
    try {
      await apiFetch("/api/audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "report.export",
          resource: fileName,
          detail: {
            fileName,
            format,
            title,
            moduleId,
            project,
            author: author.trim() || undefined,
            rowCount: rows.length,
            orientation: resolvedOrientation(collectVectorDiagram()),
            generatedAt: new Date().toISOString(),
          },
        }),
      });
    } catch { /* The report is already downloaded; logging must not block it. */ }
  }

  function downloadBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  const formats: { id: Format; label: string; description: string }[] = [
    { id: "pdf", label: "PDF", description: captureSelector ? "Fitted diagram and analysis report" : "Tabular analysis report" },
    { id: "xlsx", label: "XLSX", description: "Cover, details, revision history and results sheets" },
    { id: "pptx", label: "PPTX", description: captureSelector ? "Presentation-ready diagram and results" : "Presentation-ready results table" },
    { id: "docx", label: "DOCX", description: captureSelector ? "Diagram and results report" : "Results report" },
  ];
  const outputPageLabel = format === "pptx" ? "Standard widescreen (16:9)" : format === "xlsx" ? "Multi-sheet workbook" : "A4";

  return <>
    <button className="secondary-button" onClick={() => setOpen(true)}><Icons.upload/> {buttonLabel}</button>
    {open && <div className="export-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="export-dialog" role="dialog" aria-modal="true" aria-labelledby="export-title">
        <header><div><p className="eyebrow">DOCUMENT CONTROL</p><h2 id="export-title">Export professional report</h2><p>Create a clear engineering deliverable from the active diagram.</p></div><button className="dialog-close" onClick={() => setOpen(false)} aria-label="Close">×</button></header>
        <div className="export-dialog-body"><div className="export-main"><h3>Choose format</h3><div className="format-grid export-four">{formats.map(item => <button key={item.id} className={`${format === item.id ? "selected " : ""}${item.id === "xlsx" ? "excel" : item.id === "docx" ? "word" : item.id}`} onClick={() => setFormat(item.id)}><span>{item.label}</span><strong>{item.label} export</strong><small>{item.description}</small>{item.id === "pdf" && <i>Recommended</i>}</button>)}</div>
          <h3>Report details</h3><div className="export-fields"><label>Module / diagram ID<input value={moduleId} onChange={event => setModuleId(event.target.value)}/></label><label>Project code<input value={project} onChange={event => setProject(event.target.value)}/></label><label>Prepared by (optional)<input value={author} onChange={event => setAuthor(event.target.value)} placeholder="Name or organisation"/></label><label>Output file<input value={`${safeName}.${format}`} readOnly/></label></div>
          <h3>Page output</h3><div className="export-options"><label>Output layout<select value={outputPageLabel} disabled><option>{outputPageLabel}</option></select></label>{format !== "pptx" && <label>Orientation<select value={orientation} onChange={event => setOrientation(event.target.value as Orientation)}><option value="auto">Automatic</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>}<label className="export-check"><input type="checkbox" checked={fitToPage} onChange={event => setFitToPage(event.target.checked)}/><span><b>Compact fit to output</b><small>Reduce the complete diagram proportionally while keeping text readable.</small></span></label><label className="export-check"><input type="checkbox" checked={includeExplanation} onChange={event => setIncludeExplanation(event.target.checked)}/><span><b>Include short method notes</b><small>Add only selected calculation formulas; no connection-by-connection narrative.</small></span></label></div>
        </div><aside className="export-preview"><div className={`preview-page ${format === "pptx" || orientation === "landscape" ? "landscape" : ""}`}><div className="preview-header"><b>RAMSport</b><span>{format.toUpperCase()} PREVIEW</span></div><h4>{title}</h4><p>{subtitle}</p><dl><div><dt>PROJECT</dt><dd>{project}</dd></div><div><dt>OUTPUT</dt><dd>{outputPageLabel}{format !== "pptx" && ` — ${orientation === "auto" ? "Automatic" : orientation}`}</dd></div><div><dt>FIT</dt><dd>{fitToPage ? "Compact" : "Standard"}</dd></div><div><dt>RECORDS</dt><dd>{rows.length}</dd></div></dl>{previewImage ? <img className="preview-diagram" src={previewImage} alt="Export diagram preview"/> : <div className="preview-table">{previewLoading ? <em>Rendering diagram preview…</em> : <><i/><i/><i/><i/><i/></>}</div>}{includeExplanation && <div className="preview-explanation"><b>Calculation flow included</b><span>{Math.max(explanation.length, 1)} method and formula references will follow the diagram and results.</span></div>}<footer>{includeExplanation ? "Diagram + calculation flow" : "Diagram and engineering data"}</footer></div><span>Preview — {outputPageLabel}</span></aside></div>
        <footer className="dialog-footer"><div><Icons.shield/><span>The generated file includes document-control metadata.</span></div><button className="secondary-button" onClick={() => setOpen(false)}>Cancel</button><button className="primary-button" onClick={generate} disabled={busy}>{busy ? "Generating…" : `Generate ${format.toUpperCase()}`}</button></footer>
      </section>
    </div>}
  </>;
}
