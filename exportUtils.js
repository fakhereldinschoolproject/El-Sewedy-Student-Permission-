import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

// Export records to Excel (.xlsx)
export function exportToExcel(records, filename = 'elsewedy_permissions_report') {
  if (!records || records.length === 0) {
    alert('No data to export.');
    return;
  }

  const formattedData = records.map((r, idx) => ({
    '#': idx + 1,
    'Request Number': r.request_number,
    'Student Name (AR)': r.student_name_ar || r.student_name,
    'Student Name (EN)': r.student_name,
    'Student ID': r.student_code || r.student_id,
    'Batch': r.batch_name,
    'Class': r.class_code,
    'Reason': r.reason_ar || r.reason,
    'Exit Date': r.exit_date,
    'Exit Time': r.exit_time,
    'Status': r.status,
    'Guardian Info': r.parent_name || r.parent_guardian_info,
    'Guardian Phone': r.parent_phone || r.parent_contact_phone,
    'Submitted By': r.submitted_by_name,
    'Actual Exit Timestamp': r.exit_timestamp || 'N/A',
    'Gate Officer': r.security_officer_name || 'N/A'
  }));

  const worksheet = XLSX.utils.json_to_sheet(formattedData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Permissions');

  XLSX.writeFile(workbook, `${filename}_${new Date().toISOString().split('T')[0]}.xlsx`);
}

// Export records to PDF
export function exportToPDF(records, reportTitle = 'Student Permission Management Report') {
  if (!records || records.length === 0) {
    alert('No data to export.');
    return;
  }

  const doc = new jsPDF('landscape');

  // Header Title
  doc.setFontSize(16);
  doc.setTextColor(16, 27, 53); // Royal Navy
  doc.text('El Sewedy International School for Applied Technology and Software', 14, 16);

  doc.setFontSize(11);
  doc.setTextColor(212, 175, 55); // Luxury Gold
  doc.text(reportTitle, 14, 23);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated on: ${new Date().toLocaleString()} | Official Administrative Document`, 14, 29);

  const tableColumn = [
    '#', 'Permit #', 'Student Name', 'ID Code', 'Class', 'Reason', 'Exit Date & Time', 'Status', 'Guardian Phone', 'Actual Exit'
  ];

  const tableRows = records.map((r, idx) => [
    idx + 1,
    r.request_number,
    r.student_name,
    r.student_code || r.student_id,
    r.class_code,
    r.reason,
    `${r.exit_date} ${r.exit_time}`,
    r.status,
    r.parent_phone || r.parent_contact_phone || 'N/A',
    r.exit_timestamp ? new Date(r.exit_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'
  ]);

  doc.autoTable({
    head: [tableColumn],
    body: tableRows,
    startY: 34,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      halign: 'center'
    },
    headStyles: {
      fillColor: [16, 27, 53],
      textColor: [255, 255, 255],
      fontStyle: 'bold'
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    }
  });

  doc.save(`elsewedy_permissions_${new Date().toISOString().split('T')[0]}.pdf`);
}
