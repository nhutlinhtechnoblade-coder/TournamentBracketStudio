/**
 * Google Apps Script — Lưu trữ dữ liệu JSON giải đấu trên Google Drive
 *
 * HƯỚNG DẪN CÀI ĐẶT (2 phút):
 * 1. Truy cập https://script.google.com/ -> Nhấn "Dự án mới" (New Project).
 * 2. Xóa toàn bộ code mặc định, dán toàn bộ nội dung file này vào và nhấn Lưu (Ctrl+S).
 * 3. Nhấn "Triển khai" (Deploy) -> "Tạo bản triển khai mới" (New deployment).
 * 4. Chọn loại: "Ứng dụng web" (Web app).
 *    - Thực thi dưới dạng (Execute as): Tôi (Me)
 *    - Ai có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 5. Nhấn "Triển khai", cấp quyền truy cập Google Drive cho script.
 * 6. Copy đường dẫn Web App (https://script.google.com/macros/s/.../exec)
 *    dán vào file config.js (hoặc nhập trực tiếp trong nút "☁️ Cấu hình Cloud" ở trang admin).
 */

const FILE_NAME = 'tournament_bracket_data.json';

function getOrCreateDataFile_() {
  const files = DriveApp.getFilesByName(FILE_NAME);
  if (files.hasNext()) {
    return files.next();
  }
  return DriveApp.createFile(FILE_NAME, '{}', MimeType.PLAIN_TEXT);
}

function doGet(e) {
  try {
    const file = getOrCreateDataFile_();
    const content = file.getBlob().getDataAsString('UTF-8') || '{}';
    return ContentService
      .createTextOutput(content)
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    // Kiểm tra JSON hợp lệ trước khi ghi
    JSON.parse(raw);

    const file = getOrCreateDataFile_();
    file.setContent(raw);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, updatedAt: new Date().toISOString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
