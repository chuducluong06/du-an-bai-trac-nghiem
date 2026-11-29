# ⚡ NEXUS AI QUIZ — Hệ Thống Ôn Luyện Trắc Nghiệm Thông Minh

Ứng dụng web ôn luyện trắc nghiệm tương tác hỗ trợ nhiều dạng câu hỏi (`single`, `multi`, `truefalse`, `drag`, `fill`), nhập đề từ file Word (`.docx`), đọc tiếng Việt (TTS), thống kê kết quả và Gia sư AI tích hợp Google Gemini qua **Backend Proxy bảo mật**.

## 🔒 Kiến Trúc Bảo Mật AI (Backend Proxy)

API Key **không bao giờ** được lưu trong mã nguồn frontend (`index.html` / `Ôn Trắc Nghiệm.html`). Khi người dùng sử dụng chế độ mặc định **Google Gemini (Backend Proxy)**, trình duyệt gửi yêu cầu tới `/api/gemini`, và Serverless Function / Worker trên máy chủ mới đọc biến môi trường `GEMINI_API_KEY` để gọi Google Gemini API bằng header `x-goog-api-key`.

```text
Browser (index.html) ──POST /api/gemini──▶ Backend Proxy (api/gemini.js) ──x-goog-api-key──▶ Google Gemini API
                                                ▲
                                    ENV: GEMINI_API_KEY (bí mật)
```

---

## 🚀 Cách 1: Deploy Nhanh Trên Vercel (Khuyên dùng)

1. Push repo lên GitHub.
2. Đăng nhập [Vercel](https://vercel.com) → **Add New Project** → Chọn repo `du-an-bai-trac-nghiem`.
3. Trong mục **Environment Variables**, thêm:
   - **Name:** `GEMINI_API_KEY`
   - **Value:** API Key Google AI Studio mới của bạn
   - *(Tùy chọn)* `ALLOWED_ORIGINS`: tên miền Vercel của bạn, ví dụ `https://du-an-bai-trac-nghiem.vercel.app`
4. Nhấn **Deploy**. Vercel tự động phục vụ `index.html` ở `/` và serverless proxy ở `/api/gemini`.

### Chạy & kiểm thử local với Vercel CLI
```bash
# Tạo file .env.local từ .env.example và điền GEMINI_API_KEY
vercel dev
```

---

## ☁️ Cách 2: Deploy Proxy Trên Cloudflare Workers (Tùy chọn)

Nếu bạn host file tĩnh ở nơi khác (ví dụ GitHub Pages hoặc mở `Ôn Trắc Nghiệm.html` cục bộ):

```bash
cd workers
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

Sau khi deploy, copy URL Worker (ví dụ `https://nexus-quiz-gemini-proxy.<subdomain>.workers.dev`), mở **⚙️ Cấu hình AI** trong ứng dụng và dán vào ô **Endpoint Backend Proxy**.

---

## 🧪 Kiểm Tra Kết Nối Model

Chạy script kiểm thử bằng biến môi trường (không hardcode key):

```powershell
# Kiểm tra qua Backend Proxy đang chạy
$env:PROXY_URL="http://localhost:3000/api/gemini"
node test_thinking.js

# Hoặc kiểm tra trực tiếp bằng GEMINI_API_KEY trong môi trường shell
$env:GEMINI_API_KEY="your_new_key"
node test_thinking.js
```
