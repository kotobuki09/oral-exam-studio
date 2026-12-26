<div align="center">

<img src="../icon.svg" alt="Logo Oral Exam Studio" width="76" height="76">

# Oral Exam Studio

### **Quay một câu. Chiếu lên sân khấu. Chấm trong một chạm.**
*Random question draw · màn chiếu riêng cho sinh viên · chấm điểm ngay trên trình duyệt, không cần cài đặt*

[English](../README.md) · [Italiano](README.it.md) · **Tiếng Việt**

<p>
  <a href="https://oral-studio.netlify.app/"><img src="https://img.shields.io/badge/App trực tuyến-oral--studio.netlify.app-1D4ED8?style=for-the-badge&logo=netlify&logoColor=white" alt="Dùng thử trực tuyến trên Netlify"></a>
  <a href="https://oral-studio.netlify.app/?demo=1"><img src="https://img.shields.io/badge/Dùng thử-Sandbox Studio-047857?style=for-the-badge" alt="Dùng thử Sandbox Studio"></a>
  <a href="https://oral-studio.netlify.app/roulette.html?demo=1"><img src="https://img.shields.io/badge/Quay nhanh-Bàn quay b45309?style=for-the-badge" alt="Dùng thử bàn quay một màn hình"></a>
</p>

<p>
  <a href="https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml"><img src="https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="../CHANGELOG.md"><img src="https://img.shields.io/badge/version-2.1.0-2456C4.svg" alt="Phiên bản 2.1.0"></a>
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-1e293b.svg" alt="Giấy phép MIT"></a>
  <a href="#kiến-trúc"><img src="https://img.shields.io/badge/dependencies-0%20runtime-16734b.svg" alt="0 dependency khi chạy"></a>
  <a href="#bộ-kiểm-chứng--kiểm-thử"><img src="https://img.shields.io/badge/tests-node%3Atest-171717.svg" alt="Trình chạy test: node:test"></a>
  <a href="#bảo-mật--công-bằng-trong-thi"><img src="https://img.shields.io/badge/CSP-script--src%20'self'-172033.svg" alt="CSP: Strict Self"></a>
  <a href="SELF_HOSTING.md"><img src="https://img.shields.io/badge/PWA-offline--first-262626.svg" alt="PWA: Offline First"></a>
</p>

<p>
  <a href="https://oral-studio.netlify.app/"><b>Dùng app trực tuyến</b></a> ·
  <a href="#tổng-quan">Tổng quan</a> ·
  <a href="#demo-quay-đề">Demo quay đề</a> ·
  <a href="#tham-quan-giao-diện">Tham quan giao diện</a> ·
  <a href="#có-gì-mới-tháng-122026">Có gì mới</a> ·
  <a href="#khởi-động-nhanh">Khởi động nhanh</a> ·
  <a href="#phím-tắt">Phím tắt</a> ·
  <a href="#kiến-trúc">Kiến trúc</a> ·
  <a href="#bảo-mật--công-bằng-trong-thi">Bảo mật</a>
</p>

<br>

<img src="screenshots/social-preview.png" alt="Oral Exam Studio — bìa Manga Editorial mới với tranh nét gốc và logo vector vẽ tay" width="940">

<br>
<sub><b>Bìa mới:</b> tranh giữ nguyên độ phân giải gốc, không phóng to làm mờ; logo vector vẽ tay nét sắc ở mọi mức thu phóng; một chạm vào mọi màn hình. Cặp câu A/B được khóa trước khi quay, đề chiếu cho sinh viên không kèm đáp án, điểm chính thức chấm trong một chạm.</sub>

</div>

---

## Tổng quan

Nhiều kỳ thi vấn đáp đại học vẫn chạy bằng danh sách giấy, bảng tính, một file PDF đề cứng và đồng hồ bấm giờ trên điện thoại. **Oral Exam Studio** thay thế cách làm mong manh đó bằng một **trung tâm điều hành thi cử dữ liệu cục bộ, không cần dependency** — chạy hoàn toàn trong trình duyệt của giảng viên: không tài khoản, không cơ sở dữ liệu đám mây, không cần mạng trong phòng thi.

| Vấn đề của thi vấn đáp truyền thống | Oral Exam Studio giải quyết thế nào |
| :--- | :--- |
| **Trùng câu và xáo đề thủ công** | **Quay ngẫu nhiên bằng mật mã học, không lặp** (`roulette-core.js`): một vòng xáo cho mỗi học phần, câu nhập thêm được chèn vào vị trí ngẫu nhiên trong vòng đang chạy, cặp câu A/B thi theo họ câu cân bằng (`choosePair`), và chỉ số **sức chứa được bảo đảm** (`capacity`) không bao giờ hứa vượt khả năng. |
| **Sinh viên liếc thấy đáp án của giảng viên** | Cách ly kiến trúc nghiêm ngặt: `projector.html` không bao giờ nạp `core.js`, `db.js` hay ngân hàng đề — chỉ nhận DTO đã lược bỏ đáp án qua `publicProjection()`. Đáp án chỉ nằm trong bảng điều khiển của giảng viên (`Chỉ giảng viên · Không hiện trên màn chiếu`). |
| **Chấm điểm nhiều bước dưới áp lực** | **Chấm nhanh một chạm** (`/5` mỗi câu hoặc `/10` gộp) với phân tán không mất điểm `splitQuestionScore()` theo rubric `2/2/1`. |
| **Dữ liệu cục bộ khó quản lý, xóa là mất** | **Điều khiển xóa/làm trống có xem trước** — nêu rõ cái gì bị xóa, cái gì được giữ — cho ngân hàng câu hỏi, danh sách lớp, lịch sử quay, một đợt thi, hoặc toàn bộ học phần; gom trong `Cài đặt & sao lưu`, mỗi bước phá hủy đều phải xác nhận và ghi nhật ký. |
| **Đồng bộ nhiều cửa sổ dễ hỏng** | Đồng bộ cùng trình duyệt qua `BroadcastChannel` + `localStorage` giữa Studio và màn chiếu trong một hồ sơ trình duyệt, một origin — không cần relay mạng hay API máy chủ. |
| **Wi-Fi phòng thi yếu và lệ thuộc dịch vụ** | 0 dependency khi chạy, giao dịch IndexedDB nguyên tử, Service Worker ưu tiên offline (`sw.js`), xuất JSON/CSV/XLSX kiểm chứng được (đáp án là tùy chọn). |

### Ba màn hình đồng bộ

| Màn hình | Tệp vào | Vai trò & khả năng |
| :--- | :--- | :--- |
| **Studio giảng viên (Nhà)** | [`index.html`](../index.html) | **Trung tâm điều hành đầy đủ.** Quản lý ngân hàng nhiều học phần, danh sách sinh viên, các đợt thi, rút cặp A/B, **chấm nhanh `/5` & `/10` một chạm**, phân tách rubric `2/2/1`, bảng đáp án chỉ giảng viên, điều khiển xóa/làm trống, phân tích, biểu mẫu, bản sao JSON kiểm chứng, và giao diện Sáng/Tối đồng bộ. |
| **Bàn quay một màn hình** | [`roulette.html`](../roulette.html) | **Quay ngay trên lớp.** Ba cột `Bài · Mức độ · Mã` quay trên vòng xáo không lặp, phát `rollCue` không kèm đề sang Màn 2. Có tìm kiếm nhanh (`/`), chế độ điện ảnh (`F`, ẩn đáp án), đồng hồ đếm ngược (`T`), đọc bằng giọng trình duyệt (**mặc định TẮT**), nhập JSON/CSV/XLSX, điều khiển xóa ngân hàng/vòng quay/lịch sử quay, và chế độ **Dùng thử**. |
| **Màn chiếu sân khấu sinh viên** | [`projector.html`](../projector.html) | **Màn chiếu không đáp án, giao diện sáng/tối thích ứng.** Chiếu chuỗi quay ba cột, câu hiện tại, nút **`↻ Rút câu mẫu`** độc lập, **`Tự động đọc: TẮT`** (mặc định), và nút **`Giao diện: Sáng / Tối`** đồng bộ. Mở trực tiếp chỉ hiện câu mẫu hoặc màn chờ. |

Trang bìa của [`index.html`](../index.html) mở trước tiên: một trang Manga Editorial với tranh nét gốc, hướng dẫn nhanh và lối vào một chạm tới mọi màn hình, cả giao diện sáng lẫn tối.

---

## Demo quay đề

<div align="center">

<img src="screenshots/draw.gif" alt="Oral Exam Studio — chuỗi quay đề ba cột trên lớp" width="840">

<br>
<sub><b>Quay đề trên lớp:</b> Ba cột hiện bài học, chủ đề và mã câu trong lúc cặp đề được khóa. Màn chiếu không bao giờ lộ đề có đáp án. <code>Space</code> tua nhanh hiệu ứng, <code>prefers-reduced-motion</code> hạ trục ngay lập tức.</sub>

</div>

<br>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/08-draw-sequencer-light.png" alt="Bàn quay ở giao diện sáng"><br>
      <sub><b>Giao diện sáng</b> — Nền giấy ấm, cột quay rõ, tiến độ hiển thị, nút khóa êm dịu.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/09-draw-sequencer-dark.png" alt="Bàn quay ở giao diện tối"><br>
      <sub><b>Giao diện tối</b> — Cùng bảng điều khiển và thông tin đề trên nền tối, trạng thái giao diện đồng bộ, kèm <code>Bỏ qua Space</code>.</sub>
    </td>
  </tr>
</table>

---

## Tham quan giao diện

<div align="center">

<img src="screenshots/00-cover.png" alt="Bìa Oral Exam Studio mới ở giao diện tối" width="840"><br>
<sub><b>0. Trang bìa / Landing (<code>index.html</code>)</b> — Bìa Manga Editorial mới, chụp ở giao diện tối: tranh nét gốc sắc bén, logo vector vẽ tay, cặp dấu thương hiệu favicon + tên studio, và một chạm vào Studio, Bàn quay, Màn chiếu.</sub>

</div>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/01-roulette.png" alt="Bàn quay một màn hình"><br>
      <sub><b>1. Bàn quay một màn hình (<code>roulette.html</code>)</b> — Ba cột quay tĩnh tại, phím tắt (<code>Space</code>, <code>/</code>), bộ đếm vòng không lặp (<code>Còn N/80 câu trong vòng</code>), nút đổi giao diện và ô tìm ngân hàng.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/02-question.png" alt="Thẻ câu đã rút kèm bảng đáp án chỉ giảng viên"><br>
      <sub><b>2. Câu đã rút &amp; bảng đáp án chỉ giảng viên</b> — Chip khóa đề, tình huống đệm, và ý chính cần đạt gắn nhãn <b>Chỉ giảng viên · Không hiện trên màn chiếu</b> (màn chiếu không có cấu trúc nào chứa được phần này).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/04-studio.png" alt="Tổng quan Studio và kiểm tra sẵn sàng"><br>
      <sub><b>3. Tổng quan Studio &amp; kiểm tra sẵn sàng (<code>index.html#home</code>)</b> — Độ sẵn sàng học phần và đợt thi, nút <b>Quay dùng thử</b> &amp; <b>Dùng thử</b>, tiến độ lớp, và danh sách chờ.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/07-exam-grading.png" alt="Phòng thi trực tiếp và chấm một chạm"><br>
      <sub><b>4. Phòng thi trực tiếp &amp; chấm một chạm (<code>index.html#exam</code>)</b> — Máy trạng thái quy trình tường minh, chọn chế độ hiệu ứng (<code>Tức thì · Cân bằng · Sân khấu</code>), bảng đáp án chỉ giảng viên, và chấm nhanh <code>/5</code> &amp; <code>/10</code>.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/05-projector.png" alt="Màn chiếu sinh viên không đáp án"><br>
      <sub><b>5. Màn chiếu sân khấu sinh viên (<code>projector.html</code>)</b> — Sân khấu câu hỏi không đáp án với tóm tắt lượt rút đã xác nhận, <code>↻ Rút câu mẫu</code>, <code>Tự động đọc: TẮT</code> (mặc định), và nút giao diện đồng bộ.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/03-question-list.png" alt="Ngân hàng câu hỏi và độ phủ chủ đề"><br>
      <sub><b>6. Ngân hàng câu hỏi &amp; độ phủ chủ đề (<code>index.html#bank</code>)</b> — Nhóm theo bài, chủ đề, danh sách phẳng hoặc A/B; soát huy hiệu đáp án tùy chọn (<code>Có đáp án</code>); khử trùng cú pháp câu; nhập JSON/CSV/XLSX.</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="screenshots/06-mobile.png" alt="Bố cục di động của thẻ câu đã rút" width="300"><br>
  <sub><b>Bố cục di động (<code>390×850</code>)</b> — Thẻ câu hỏi và thông tin lượt rút tự xếp lại cho điện thoại, máy tính bảng mà không đổi quy trình trên lớp.</sub>
</div>

---

## Có gì mới (tháng 12/2026)

### Bìa Manga Editorial xây lại

- **Sắc ở độ phân giải gốc.** Tranh bìa được cắt đúng kích thước điểm ảnh, không bao giờ phóng to ở 1×; bản `-hd` (Lanczos + unsharp) phục vụ màn 1.5× chính xác.
- **Logo vector vẽ tay.** Tựa đề là vector thật (`app/wordmark.js`) nên sắc ở mọi mức thu phóng và đi theo mực son đỏ của giao diện.
- **Cặp dấu thương hiệu favicon.** Mọi thanh trình duyệt đều ghép dấu favicon với tên studio bằng font Lora.
- **Một trang landing đúng nghĩa.** Thanh bìa dính đầu, thẻ tính năng, hướng dẫn nhanh tích hợp, lối vào một chạm tới mọi màn hình — cả giao diện sáng lẫn tối.

### Điều khiển xóa/làm trống

- **Năm thao tác đặt lại phạm vi rõ ràng**, gom trong **`Cài đặt & sao lưu`**: xóa toàn bộ câu hỏi, xóa danh sách sinh viên, đặt lại lịch sử quay, đặt lại một đợt thi, hoặc làm trống học phần.
- **Mỗi thao tác xem trước chính xác cái bị xóa và cái được giữ** — ví dụ xóa danh sách lớp vẫn giữ sinh viên đã có lượt thi để bảo vệ điểm đã ghi.
- **Làm trống học phần phải gõ `XOA` để xác nhận và tự tải bản sao hoàn tác trước khi xóa**; mọi bước phá hủy đều ghi vào nhật ký.

### Quay ngẫu nhiên đã kiểm chứng

- **Ngẫu nhiên đều bằng mật mã học.** Mọi chỉ số ngẫu nhiên đều lấy từ `crypto.getRandomValues` kèm rejection sampling — không lệch modulo ở bất kỳ đường rút nào.
- **Vòng không lặp sống qua mỗi lần tải lại.** Vòng xáo lưu theo học phần (`Còn N câu trong vòng`); câu nhập thêm chèn vào vòng đang chạy **ở vị trí ngẫu nhiên** (`mergeIntoBag`), không bao giờ thành một đoạn chạy theo thứ tự file.
- **Cặp câu công bằng theo họ câu.** `choosePair` rút cặp đều theo họ câu và không tái dùng một họ câu trong một lượt.
- **Sức chứa trung thực.** `capacity` trả về **`Cặp được bảo đảm`** — cận dưới tính theo họ câu đã tiêu hao, không phải con số lạc quan: 0 ca báo vượt trong kiểm tra vét cạn 5.000 ngân hàng.
- **Chứng minh lúc chạy.** Các hồ sơ trình duyệt mới quay ra các chuỗi khác nhau, không theo thứ tự, không lặp; sáu sinh viên thi rút ra 12 mã câu đôi một khác nhau.

Xem [CHANGELOG.md](../CHANGELOG.md) để có đầy đủ nhật ký phát hành.

---

## Có gì mới trong v2.1.0

### Lớp học Komorebi

- **Một nguồn thiết kế dùng chung.** Cả bốn trang dùng [`app/styles.css`](../app/styles.css) theo token. Giấy washi ấm, mực sumi, son đỏ tiết chế và khoảng rộng hỗ trợ việc đọc tiếng Việt trên lớp.
- **Điều khiển yên tĩnh hơn.** Nhãn chương trang trí, eyebrow tiếng Anh lặp, thẻ dọc và các vệt tốc độ đã bị loại. Nút thao tác thi vẫn hiện rõ mà không tranh chấp với câu hỏi.
- **Tranh gốc đúng chỗ.** Tranh đồng quê chỉ xuất hiện trên Tổng quan Studio trống. Ngân hàng, phòng thi, bàn quay và màn chiếu giữ sự chú ý cho nội dung.
- **Giao diện sáng/tối thích ứng.** Studio, Bàn quay và Màn chiếu dùng chung một lựa chọn giao diện và tự thích ứng máy tính để bàn, máy tính bảng, điện thoại.
- **Tương thích trang đệm cũ.** [`app/shell.css`](../app/shell.css) dựng sẵn chỉ là bản import nhỏ cho HTML đệm cũ. Trang mới nạp `app/styles.css` trực tiếp.

### Ranh giới màn chiếu

- **Phạm vi theo học phần và chế độ dùng thử.** Kênh và dữ liệu màn chiếu được giới hạn theo học phần và chế độ demo. Payload lệch phạm vi bị từ chối.
- **Không câu cũ khi mở trực tiếp.** Không có token giảng viên đang sống, màn chiếu hiện câu mẫu cục bộ hoặc màn chờ, không khôi phục câu cũ từ bộ nhớ.
- **Đồng bộ cùng hồ sơ, cùng origin.** Studio, Bàn quay và Màn chiếu liên lạc qua `BroadcastChannel` có phạm vi và `localStorage` cùng origin. Không relay mạng mặc định, không đồng bộ chéo thiết bị, không API máy chủ.
- **Chiếu không đáp án.** Màn chiếu chỉ nhận DTO câu hỏi được phép. Nó không nạp `core.js`, `db.js`, hay ngân hàng đề.

### Độ bền và phục hồi

- **Ghi lỗi vẫn giữ lựa chọn hiện tại**, không hiện thông báo thành công.
- **Học phần đang chọn được giữ** khi di chuyển giữa Studio và Bàn quay.
- **Hash URL Bàn quay sai định dạng** mở ra trạng thái phục hồi được thay vì văng lỗi.
- **Bản sao Bàn quay dùng xuất bản v2 được bảo vệ** kèm checksum nội dung và kiểm tra khi khôi phục.
- **Cập nhật Service Worker theo giai đoạn** — tiếp tục dùng bản đệm đã cài trong khi worker mới chờ giảng viên xác nhận. Ứng dụng không đổi phiên bản giữa một lượt thi đang chạy.

### Ngữ nghĩa bàn phím và hộp thoại

- **Bảng lệnh dùng ngữ nghĩa combobox và listbox.** Tùy chọn đang chọn được nêu bằng `aria-activedescendant` và `aria-selected`. Mũi tên, Enter và Escape có hành vi tường minh.
- **Hộp thoại gốc giữ tiêu điểm bàn phím** và trả tiêu điểm về phần tử đã gọi khi đóng.

---

## Dùng trực tuyến (demo có sẵn)

Không cần cài đặt — mở app tĩnh đã triển khai trong bất kỳ trình duyệt hiện đại nào (mọi dữ liệu nằm trong IndexedDB của trình duyệt bạn):

| Màn hình | URL trực tuyến | Dùng để |
| :--- | :--- | :--- |
| **Studio (Nhà)** | <https://oral-studio.netlify.app/> | Toàn bộ Studio giảng viên (`Tổng quan kỳ thi`, danh sách lớp, ngân hàng, phòng thi, chấm một chạm) |
| **Sandbox dùng thử** | <https://oral-studio.netlify.app/?demo=1> | Không gian demo cách ly với sinh viên giả lập & ngân hàng khởi đầu |
| **Bàn quay (dùng thử)** | <https://oral-studio.netlify.app/roulette.html?demo=1> | Quay câu trên lớp (`Space` để quay, `/` để tìm) |
| **Màn chiếu sinh viên** | <https://oral-studio.netlify.app/projector.html#screen-demo> | Màn chiếu không đáp án với giao diện sáng/tối |

---

## Khởi động nhanh (tự triển khai)

Cần **Node.js 18+** (hoặc Python 3.9+ qua `start_server.py` cho chế độ tĩnh). Không cần cài gói ngoài nào.

```bash
git clone https://github.com/kotobuki09/oral-exam-studio.git
cd oral-exam-studio
npm start
```

Mở **<http://localhost:3000/>** cho **Studio** (đổi cổng bằng `PORT=8080 npm start`). Mặc định máy chủ cục bộ chỉ gắn giao diện loopback (`127.0.0.1`), nên chỉ máy này truy cập được. Mở:

- **Studio giảng viên**: `http://localhost:3000/` (hoặc `http://localhost:3000/?demo=1` cho chế độ dùng thử)
- **Bàn quay (quay nhanh / dùng thử)**: `http://localhost:3000/roulette.html?demo=1`
- **Màn chiếu** (đồng bộ cùng trình duyệt): `http://localhost:3000/projector.html#screen-demo`

```bash
npm test          # Chạy test đơn vị, bảo mật và tích hợp (node:test)
npm run build     # Xuất site tĩnh sản xuất vào dist/ và đóng dấu bộ đệm sw.js
npm run verify    # Trọn gói: npm test + npm run build + kiểm toán an toàn dữ liệu công khai
```

> [!NOTE]
> Luôn mở app qua `http://` hoặc `https://` (không dùng `file://`), vì IndexedDB, ES modules và Service Worker cần một origin chuẩn.
>
> Đọc tự động trên màn chiếu mặc định **TẮT** (`Tự động đọc: TẮT`) và dùng giọng `SpeechSynthesis` có sẵn của trình duyệt. Không proxy TTS máy chủ, không token đọc được phía client, không khóa nhà cung cấp nào được đóng gói.

---

## Phím tắt

| Bối cảnh | Phím | Hành động |
| :--- | :--- | :--- |
| **Bàn quay (`roulette.html`)** | `Space` | Quay câu tiếp theo trong vòng không lặp |
| **Bàn quay (`roulette.html`)** | `/` | Đưa tiêu điểm vào ô tìm ngân hàng |
| **Bàn quay (`roulette.html`)** | `F` | Bật/tắt **Chế độ điện ảnh** (ẩn đáp án giảng viên) |
| **Bàn quay (`roulette.html`)** | `T` | Bật hoặc chuyển đồng hồ đếm ngược 2 phút |
| **Màn chiếu (`projector.html`)** | `Space` | Tua ngay chuỗi quay tới thẻ câu hỏi |
| **Màn chiếu (`projector.html`)** | `A` | Bật/tắt đọc tự động (**mặc định TẮT**) |
| **Studio (`index.html`)** | `Ctrl + K` / `⌘ + K` | Mở bảng lệnh nhanh (nhảy giữa các màn & công cụ) |
| **Phòng thi (`index.html#exam`)** | `Space` | Bật/dừng đồng hồ trả lời của câu hiện tại |
| **Phòng thi (`index.html#exam`)** | `R` | Rút cặp câu, hoặc mở Câu 2 khi cặp đã khóa |
| **Phòng thi (`index.html#exam`)** | `1` / `2` | Chuyển giữa Câu 1 và Câu 2 |
| **Phòng thi (`index.html#exam`)** | `N` | Sang sinh viên tiếp theo |
| **Hộp thoại chuỗi quay** | `Esc` | Tua nhanh hiệu ứng ngay, không đổi kết quả đã chốt |

---

## Quy trình chấm một chạm

```text
┌──────────────────────┐     ┌──────────────────────┐     ┌───────────────────────────┐
│  1. Chọn sinh viên   │ ──▶ │  2. Rút & khóa cặp   │ ──▶ │  3. Chiếu thẻ câu hỏi     │
│  Từ hàng đợi lớp     │     │  A/B chốt vào IDB     │     │  Không đáp án ở Màn 2     │
└──────────────────────┘     └──────────────────────┘     └───────────────────────────┘
                                                                            │
┌──────────────────────┐     ┌──────────────────────┐                    ▼
│  5. Chốt & sang SV   │ ◀── │  4. Chấm trong 1 chạm │ ◀──────────────────┘
│  Điểm /10 chính thức │     │  Bấm /5 hoặc gộp /10   │
└──────────────────────┘     └──────────────────────┘
```

1. **Chọn sinh viên**: chọn ứng viên tiếp theo trong danh sách lớp hoặc bấm **Sinh viên tiếp →**.
2. **Rút & khóa cặp**: bấm **BẮT ĐẦU RÚT ĐỀ**. Câu A và câu B được chọn và khóa nguyên tử trong IndexedDB **trước khi** khung hiệu ứng đầu tiên chạy.
3. **Chiếu & trình bày**: sinh viên đọc câu trên `projector.html` (hoặc nghe qua giọng đọc của trình duyệt).
4. **Chấm trong một chạm**: bấm một điểm `/5` cho từng câu — hoặc bấm điểm gộp `/10` để chấm trọn lượt. Chỉ khi muốn rubric đầy đủ mới mở **Gợi ý tiêu chí & chấm chi tiết 2/2/1**.
5. **Chốt & sang lượt sau**: bấm **Chốt điểm & sang SV tiếp →** để khóa điểm `/10` chính thức và tự động đưa sinh viên chưa chấm tiếp theo vào hàng đợi.

---

## Đưa đề của riêng bạn

Kho công khai kèm **ngân hàng khởi đầu 80 câu mô phỏng** (`data/demo-bank.json`). Nạp ngân hàng học phần của bạn trong vài giây:

1. Bấm **Nạp câu hỏi** trên `roulette.html` hoặc mở **Ngân hàng câu hỏi → Nhập ngân hàng** trong Studio (`index.html`).
2. Chọn tệp `.json`, `.csv` hoặc `.xlsx` (mẫu sẵn dùng nằm trong [`templates/`](../templates/) hoặc thẻ **Biểu mẫu**). **Đáp án và rubric là tùy chọn** — ngân hàng vẫn chạy đầy đủ khi không có đáp án.
3. Soát bản xem trước xác thực trực tiếp (câu được nhận, xử lý trùng mã, và các lưu ý).
4. Xác nhận nhập. Câu nạp vào được đánh dấu `APPROVED` ngay và **chèn vào vòng không lặp đang chạy ở vị trí ngẫu nhiên** — lần nhập nào cũng không thành một đoạn chạy dự đoán được.

Xem [`ADDING_QUESTIONS.md`](ADDING_QUESTIONS.md) để có đặc tả lược đồ đầy đủ.

---

## Kiến trúc

```text
index.html      ──▶ app/app.js        ──▶ app/core.js           (logic thuần, phân tách 1 điểm, CSV/XLSX)
                                     └─▶ app/wordmark.js       (logo vector dựng sẵn)
                                     └─▶ app/db.js             (giao dịch IndexedDB nguyên tử + khóa phiên bản)
roulette.html   ──▶ app/roulette.js   ──▶ app/roulette-core.js  (chính sách quay vòng không lặp, đồng bộ rollCue)
projector.html  ──▶ app/projector.js  ──▶ BroadcastChannel + localStorage (cùng trình duyệt, chỉ DTO không đáp án)
```

### Hệ thống thiết kế

[`app/styles.css`](../app/styles.css) là bảng kiểu theo token chuẩn cho Studio, Bàn quay, Màn chiếu và trang tương thích Studio. [`app/shell.css`](../app/shell.css) dựng sẵn chỉ import nó cho HTML đệm cũ. [`DESIGN.md`](../DESIGN.md) là tài liệu thiết kế chuẩn, gồm cả đường ống tranh bìa trong `tools/cover-art/`.

| Nhóm token | Dùng để |
| :--- | :--- |
| `--paper`, `--paper-raised`, `--paper-sunken` | Nền giấy washi ấm cho trang, thẻ và vùng lõm |
| `--ink`, `--ink-soft`, `--ink-faint` | Chữ mực sumi với các cấp dịu cho thông tin phụ |
| `--line`, `--line-strong` | Viền êm và ranh giới điều khiển |
| `--vermilion`, `--vermilion-strong`, `--vermilion-soft` | Nhấn mạnh tiết chế cho thao tác chính, liên kết, trạng thái hiện tại |
| `--moss`, `--gold`, `--sky` | Màu tín hiệu lớp học cho xác nhận, chú ý, thông tin |
| `--focus`, `--focus-ring` | Tiêu điểm bàn phím hiển thị rõ ở cả hai giao diện |
| `--font-sans`, `--font-mono` | Chữ giao diện tiếng Việt và số liệu thẳng hàng |
| `--space-*`, `--radius-*`, `--motion-*` | Khoảng cách, khối và chuyển động tiết chế dùng chung |

Cùng bộ token điều khiển bố cục thích ứng, hộp thoại, bề mặt quay, hành vi giảm chuyển động, chế độ forced-colors và bản in. [`ACCESSIBILITY.md`](ACCESSIBILITY.md) xác định mức trình duyệt hỗ trợ và mục tiêu WCAG.

---

## Bảo mật & công bằng trong thi

> [!IMPORTANT]
> Mọi quy tắc công bằng đều được thực thi trong logic thuần (`app/core.js`, `app/roulette-core.js`) và có test tự động trong `tests/` bảo chứng — không chỉ là giao diện giấu đi.

- **Khóa trước hiệu ứng, có tính thẩm quyền**: `C.drawPair()` chốt trong IndexedDB **trước khi** khung trục đầu tiên chạy. Tua nhanh hay tải lại đều không đổi câu đã rút.
- **Ngẫu nhiên đều bằng mật mã học**: mọi đường rút đều dùng `crypto.getRandomValues` kèm rejection sampling — không lệch modulo. Xáo vòng, quay và chọn cặp đều đạt kiểm tra đều phương χ².
- **Vòng không lặp, nhập trung thực**: vòng xáo lưu theo học phần và sống qua lần tải lại; mã câu nhập thêm chèn vào vòng đang chạy ở vị trí ngẫu nhiên (`mergeIntoBag`), không thành đuôi theo thứ tự file.
- **Cặp thi công bằng theo họ câu**: `choosePair` rút cặp đều theo họ câu, không tái dùng một họ trong một lượt; hai sinh viên cùng buổi không bao giờ trùng họ câu khi ngân hàng còn tránh được.
- **Chỉ báo sức chứa được bảo đảm**: `capacity` tính chỗ theo họ đã tiêu hao, không tái dùng, và trả về **`Cặp được bảo đảm`** — cận dưới an toàn để hứa với sinh viên. Kiểm tra vét cạn 5.000 ngân hàng ngẫu nhiên: 0 ca báo vượt.
- **Phân biệt `null` và `0`**: `null` (*chưa chấm*) và `0` (*chấm được 0*) khác nhau nghiêm ngặt trong logic, huy hiệu giao diện, xuất bảng điểm và phân tích.
- **Màn chiếu không đáp án ngay từ cấu trúc**: `projector.html` không nạp `core.js`, `db.js` hay ngân hàng đề. `C.publicProjection()` lược `expected_key_points`, `rubric`, `common_misconceptions` và mọi trường chỉ giảng viên trước khi phát đi.
- **Chống chèn công thức CSV**: `C.safeCell()` vô hiệu `=`, `+`, `-`, `@` đầu ô và ký tự điều khiển (`\u0000`–`\u001F`, `\u007F`, `\u0085`); `C.toCSV()` lược `CR`/`LF` trần trong ô.
- **CSP nghiêm ngặt**: mọi điểm vào HTML và `_headers` ép `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'`.
- **Máy chủ cục bộ chỉ loopback**: `server.mjs` phục vụ app tĩnh trên `127.0.0.1` mặc định. Sản phẩm mặc định không kèm relay `/api/projector-sync` và không khóa TTS đọc được phía client.
- **Bản sao v2 & cập nhật theo giai đoạn**: bản sao JSON ghi phiên bản định dạng và checksum nội dung, khôi phục chạy thử trước khi áp dụng và chụp ảnh rollback, cập nhật Service Worker chờ giảng viên xác nhận.

---

## Bộ kiểm chứng & kiểm thử

Chạy trọn gói kiểm chứng trước khi triển khai:

```bash
npm run verify
```

Bộ test hiện giữ **247 test đạt** trên:

| Bộ test | Tệp | Kiểm chứng |
| :--- | :--- | :--- |
| **Lõi & chính sách quay** | `tests/roulette.test.mjs` | Vòng không lặp, `mergeIntoBag` chèn vị trí ngẫu nhiên, quy tắc rút thuần, markup trục an toàn CSP |
| **Nhóm & sức chứa** | `tests/flexible-grouping.test.mjs` | Cặp cân bằng họ câu, sức chứa bảo đảm theo họ tiêu hao, chỗ ở chế độ cho lặp |
| **Cơ sở dữ liệu & đồng thời** | `tests/db.test.mjs` | Giao dịch nguyên tử, khóa lạc quan, xung đột phiên bản |
| **Hai màn & chấm 1 điểm** | `tests/roadmap-phase2.test.mjs` | Giám sát heartbeat, phương án chặn popup, đồng bộ toàn màn, `splitQuestionScore` `/5` & `/10`, mở Câu 2 tự do |
| **Điều khiển xóa/làm trống** | `tests/clear-reset.test.mjs` | Thao tác phá hủy theo phạm vi, bảo vệ sinh viên đã có điểm, làm trống kèm bản sao hoàn tác |
| **Bề mặt bảo mật** | `tests/security.test.mjs` | Vô hiệu chèn CSV, header CSP nghiêm ngặt, gia cố yêu cầu |
| **Nhập sinh viên & ngân hàng** | `tests/student-import.test.mjs`, `tests/import-formats.test.mjs` | Ánh xạ CSV 3 & 19 cột, khứ hồi XLSX/JSON, đáp án tùy chọn, tách giảng viên–màn chiếu |
| **Biểu mẫu & đọc tự động** | `tests/templates.test.mjs`, `tests/autoread.test.mjs` | Tải mẫu, nối tải lên, TTS mặc định TẮT & giọng đọc màn chiếu |
| **Kiểm toán cây công khai** | `tools/check-public.mjs` | Bảo đảm không có danh sách sinh viên thật, điểm, ngân hàng riêng hay khóa API nào trong kho (chạy trong `npm run verify`) |

---

## Chỉ mục tài liệu

- [Sổ tay vận hành (`docs/OPERATOR_RUNBOOK.md`)](OPERATOR_RUNBOOK.md) — Chuẩn bị → Kiểm tra trước → Buổi thi trực tiếp → Phục hồi → Kết thúc
- [Vận hành & tư thế bảo mật (`docs/OPERATIONS.md`)](OPERATIONS.md) — kiến trúc local-first, mô hình đe doạ, bản sao v2, cập nhật theo giai đoạn
- [Khả năng truy cập (`docs/ACCESSIBILITY.md`)](ACCESSIBILITY.md) — mục tiêu WCAG 2.2 AA, danh sách kiểm chứng, khoảng trống đã biết
- [Quyết định kiến trúc (`docs/DECISIONS.md`)](DECISIONS.md) — ADR cho đồng bộ, giọng trình duyệt, lưu trữ, bản sao v2, cập nhật theo giai đoạn
- [Ngôn ngữ thiết kế (`DESIGN.md`)](../DESIGN.md) — hệ Manga Editorial: token, tài sản bìa và script tái tạo
- [Thêm & định dạng câu hỏi (`docs/ADDING_QUESTIONS.md`)](ADDING_QUESTIONS.md)
- [Kiến trúc & ranh giới dữ liệu (`docs/ARCHITECTURE.md`)](ARCHITECTURE.md)
- [Riêng tư & lưu trữ cục bộ (`docs/PRIVACY.md`)](PRIVACY.md)
- [Tự triển khai & dựng tĩnh (`docs/SELF_HOSTING.md`)](SELF_HOSTING.md)
- [README tiếng Anh (`README.md` ở gốc kho)](../README.md)
- [README tiếng Ý (`docs/README.it.md`)](README.it.md)
- [Nhật ký thay đổi (`CHANGELOG.md`)](../CHANGELOG.md)
- [Hướng dẫn đóng góp (`CONTRIBUTING.md`)](../CONTRIBUTING.md)

## Giấy phép

Phát hành theo [giấy phép MIT](../LICENSE).
