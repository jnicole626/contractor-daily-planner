import PDFDocument from "pdfkit";

export interface EstimateDocumentData {
  companyName: string;
  estimateNumber: string;
  customerName: string;
  customerEmail?: string | null;
  propertyAddress: string;
  jobTitle: string;
  scopeSummary: string;
  lineItems: Array<{ description: string; quantity: number; unit: string; unitPriceCents: number; lineTotalCents: number }>;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  depositDueCents: number;
  fixedPriceStatement: string;
  exclusions?: string | null;
  paymentTerms?: string | null;
  scheduleTerms?: string | null;
}

export interface DocumentAttachment {
  filename: string;
  content: Buffer;
  contentType: "application/pdf";
}

function money(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function addHeader(doc: PDFKit.PDFDocument, data: EstimateDocumentData, title: string): void {
  const brandName = data.companyName || "Solo Stone Services";
  doc.save();
  doc.roundedRect(54, 42, 504, 88, 6).fill("#29231f");
  doc.fillColor("#64743b").roundedRect(70, 58, 48, 48, 6).fill();
  doc.fillColor("#f4eee5").font("Helvetica-Bold").fontSize(18).text("SS", 78, 71, { width: 32, align: "center" });
  doc.fillColor("#f4eee5").font("Helvetica-Bold").fontSize(17).text(brandName.toUpperCase(), 132, 58, { width: 292 });
  doc.fillColor("#b9afa2").font("Helvetica").fontSize(8).text("LANDSCAPING  ·  STONEWORK  ·  PROPERTY MAINTENANCE", 132, 82, { width: 300 });
  doc.fillColor("#f4eee5").fontSize(8).text("(512) 829-1859  ·  solostoneservices@gmail.com", 132, 101, { width: 300 });
  doc.fillColor("#f4eee5").font("Helvetica-Bold").fontSize(9).text(title.toUpperCase(), 408, 72, { width: 132, align: "right" });
  doc.restore();
  doc.y = 150;
  doc.strokeColor("#c9c0b5").lineWidth(3).moveTo(54, doc.y).lineTo(558, doc.y).stroke();
  doc.moveDown(1.1);
  doc.fillColor("#29231f").font("Helvetica").fontSize(10);
}

function addLabel(doc: PDFKit.PDFDocument, label: string, value: string): void {
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#64743b").text(label.toUpperCase());
  doc.font("Helvetica").fontSize(10).fillColor("#29231f").text(value || "Not provided");
  doc.moveDown(0.35);
}

function buildPdf(data: EstimateDocumentData, agreement: boolean): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 54, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    addHeader(doc, data, agreement ? "Landscaping Service Agreement" : "Estimate");
    if (!agreement) {
      doc.fontSize(9).fillColor("#786e66").text(`Estimate No.: ${data.estimateNumber}    Date: ${new Date().toLocaleDateString("en-US")}`, { align: "right" });
      doc.moveDown(1);
      addLabel(doc, "Customer Name", data.customerName);
      addLabel(doc, "Contact Info", data.customerEmail ?? "");
      addLabel(doc, "Service Address", data.propertyAddress);
      doc.moveDown(0.5);
      doc.font("Helvetica-Bold").fontSize(12).fillColor("#29231f").text(data.jobTitle);
      doc.moveDown(0.35);
      doc.font("Helvetica").fontSize(10).text(data.scopeSummary);
      doc.moveDown(0.8);
      doc.font("Helvetica-Bold").fontSize(10).text("SERVICE DESCRIPTION", 54, doc.y);
      doc.moveDown(0.3);
      for (const item of data.lineItems) {
        doc.font("Helvetica-Bold").text(item.description, 60, doc.y, { continued: true });
        doc.font("Helvetica").text(`  ${item.quantity} ${item.unit} · ${money(item.lineTotalCents)}`, { align: "right" });
      }
      doc.moveDown(0.7);
      doc.font("Helvetica").fontSize(10).text(`Subtotal: ${money(data.subtotalCents)}`, { align: "right" });
      doc.text(`Discount: ${money(data.discountCents)}`, { align: "right" });
      doc.text(`Tax: ${money(data.taxCents)}`, { align: "right" });
      doc.font("Helvetica-Bold").fontSize(13).text(`Total: ${money(data.totalCents)}`, { align: "right" });
      doc.moveDown(1);
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#64743b").text("DEPOSIT & FIXED-PRICE TERMS");
      doc.font("Helvetica").fillColor("#29231f").fontSize(10).text(`50% deposit due to reserve time and materials: ${money(data.depositDueCents || Math.round(data.totalCents * 0.5))}. ${data.fixedPriceStatement} Additional work will receive a new estimate.`);
      if (data.exclusions) { doc.moveDown(0.6); addLabel(doc, "Notes / Exclusions", data.exclusions); }
      doc.moveDown(1.2);
      doc.font("Helvetica").fontSize(9).fillColor("#786e66").text("Office: (512) 829-1859 · solostoneservices@gmail.com · Cell: (737) 775-6267");
    } else {
      doc.fontSize(16).font("Helvetica-Bold").fillColor("#29231f").text("LANDSCAPING SERVICE AGREEMENT", { align: "center" });
      doc.moveDown(0.6);
      doc.font("Helvetica").fontSize(10).text(`This Service Agreement ("Agreement") is between ${data.companyName} ("Contractor") and ${data.customerName} ("Customer") for the work described in estimate ${data.estimateNumber}. By accepting the bid and paying the required deposit, Customer agrees to the following terms.`);
      const sections: Array<[string, string]> = [
        ["1. Scope of Work", "Contractor will provide the labor, materials, equipment, and services described in the accepted bid or estimate. Any work requested outside the original scope may require additional charges and must be approved by the Customer before the additional work is performed."],
        ["2. Deposit & Scheduling", `Upon acceptance of the bid, a 50% deposit of the total quoted price (${money(data.depositDueCents || Math.round(data.totalCents * 0.5))}) is required before the job will be scheduled. A job is not considered scheduled or reserved until the required deposit has been received. The remaining 50% balance is due immediately upon completion unless otherwise stated in writing.`],
        ["3. Payment", "Payment must be made in cash. The only checks accepted are checks drawn on Johnson City Bank. Checks from any other financial institution will not be accepted. Customer is responsible for having final payment available when the work is completed."],
        ["4. Changes & Additional Work", "The quoted price covers only the work described in the accepted bid. Changes requested by the Customer, additional services, unforeseen site conditions, or additional materials may result in additional charges. Contractor will notify the Customer of significant additional costs before proceeding whenever reasonably possible."],
        ["5. Access to Property", "Customer agrees to provide reasonable access to the property on scheduled workdays. Customer is responsible for identifying known underground utilities, private lines, irrigation components, septic systems, invisible fencing, or other concealed property features that may affect the work."],
        ["6. Weather & Scheduling", "Landscaping and outdoor work may be affected by rain, severe weather, ground conditions, material availability, equipment issues, or other circumstances outside Contractor's reasonable control. Scheduled dates may therefore be adjusted when necessary. A weather or unavoidable scheduling delay does not constitute abandonment of the job."],
        ["7. Customer Responsibilities", "Before work begins, Customer should remove vehicles, furniture, decorations, toys, pet waste, and other personal property from the work area when applicable. Pets and children must be kept safely away from active work areas and equipment."],
        ["8. Existing Property Conditions", "Contractor will use reasonable care while performing services but is not responsible for pre-existing damage, unhealthy or diseased vegetation, concealed conditions, or damage caused by conditions that could not reasonably have been identified before work began."],
        ["9. Plants, Lawns & Landscaping", "Because plant and lawn health can be affected by weather, watering, soil conditions, pests, disease, animals, and Customer maintenance after installation, Contractor cannot guarantee the continued survival or condition of plants, grass, seed, sod, or other living materials unless a separate written warranty is specifically provided."],
        ["10. Completion & Final Payment", "Work will be considered complete when the services described in the accepted bid have been substantially performed. Any concern regarding completed work should be brought to Contractor's attention promptly so there is an opportunity to inspect and address the concern. The remaining 50% balance is due upon completion."],
        ["11. Acceptance", "By signing below, Customer confirms that they have reviewed and accepted the accompanying bid, understand the scope of work, and agree to the payment and service terms contained in this Agreement."],
      ];
      for (const [heading, body] of sections) {
        doc.moveDown(0.7).font("Helvetica-Bold").fontSize(10).fillColor("#29231f").text(heading);
        doc.moveDown(0.2).font("Helvetica").fontSize(9).text(body, { lineGap: 2 });
      }
      doc.moveDown(1).font("Helvetica-Bold").fontSize(10).text(`Customer Name: ${data.customerName}`);
      doc.font("Helvetica").fontSize(10).text(`Address: ${data.propertyAddress}`);
      doc.text(`Estimate Number: ${data.estimateNumber}`);
      doc.text(`Total Bid Amount: ${money(data.totalCents)}`);
      doc.text(`Deposit Due: ${money(data.depositDueCents || Math.round(data.totalCents * 0.5))}`);
      doc.text(`Remaining Balance: ${money(data.totalCents - (data.depositDueCents || Math.round(data.totalCents * 0.5)))}`);
      doc.moveDown(1.2).text("Customer Signature: _______________________________   Date: __________________");
      doc.moveDown(0.8).text("Contractor Signature: ______________________________   Date: __________________");
      doc.moveDown(1).fontSize(9).fillColor("#786e66").text("Office: (512) 829-1859 · solostoneservices@gmail.com · Cell: (737) 775-6267");
    }
    doc.end();
  });
}

export async function createEstimateAttachments(data: EstimateDocumentData): Promise<DocumentAttachment[]> {
  const [estimate, agreement] = await Promise.all([buildPdf(data, false), buildPdf(data, true)]);
  const base = data.estimateNumber.replace(/[^a-z0-9-_]+/gi, "-");
  return [
    { filename: `${base}-estimate.pdf`, content: estimate, contentType: "application/pdf" },
    { filename: `${base}-service-agreement.pdf`, content: agreement, contentType: "application/pdf" },
  ];
}
