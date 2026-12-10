# Radar ưu đãi Đà Nẵng

**Ảnh danh sách cho nhân viên (1.0.5):** chọn hiển thị 10 / 20 / 30 sản phẩm, tích chọn danh sách rồi bấm **Xuất ảnh danh sách**. Mỗi ảnh có số thứ tự, đầy đủ tên sản phẩm, giá gốc, giá bán, tiền giảm, % giảm, địa chỉ cửa hàng và giờ đọc giá. Bố cục danh sách 10 / 20 / 30 sản phẩm trên một ảnh PNG dọc, không cần tải ảnh sản phẩm nên nhẹ hơn chế độ truyền thông. Nếu chỉ có 14 sản phẩm hợp lệ, xuất đúng 14 dòng. Có thể chọn tối đa 30 sản phẩm; chọn 10 hoặc 20 dòng/ảnh khi muốn chia nhiều ảnh. Giá/tồn được kiểm tra lại trước khi xuất; sản phẩm chưa xác minh đủ bị loại và có thông báo. Ảnh danh sách dùng chung nút lưu, tải PNG và chia sẻ của điện thoại.

**Đăng nhập lần đầu trên web:** mở **Lần đầu sử dụng? Yêu cầu cấp quyền** trên trang đăng nhập và gửi họ tên, email, kèm cửa hàng hoặc bộ phận nếu muốn. Quản trị chính `dohung712@gmail.com` xử lý trong **Quản trị email → Yêu cầu chờ duyệt**. Sau khi quản trị xác nhận, nhân viên đăng nhập bằng email đã duyệt và mật khẩu lần đầu do quản trị hướng dẫn, rồi đổi mật khẩu trong **Tài khoản**. Yêu cầu được lưu trong Radar để quản trị kiểm tra. Bản Windows chạy độc lập với tài khoản web.

Bản hosted có `worker/access.mjs`, `worker/access-ui.html`, `drizzle/0000_access.sql` và `scripts/build-hosted.mjs`. Cần binding D1 `DB`, secret `RADAR_ACCESS_PEPPER` riêng và cấu hình `ACCESS_AUTH_REQUIRED=1`. Chỉ bật `ACCESS_SETUP_ALLOWED=1` trong bước khởi tạo trên Site riêng tư do chủ tài khoản quản lý, tắt sau khi xong. Không đưa database, session, liên kết mời hoặc secret vào Git. Builder hosted mặc định từ chối nếu thiếu cấu hình. `scripts/build.mjs` vẫn tạo bản Windows độc lập như trước. Kiểm thử quyền với `node scripts/test-access.mjs`; kiểm thử Worker hosted với `node scripts/build-hosted.mjs` rồi `node --experimental-vm-modules scripts/test-access-built.mjs`.

**Lưu và chia sẻ ảnh trên điện thoại:** sau khi tạo ảnh, bấm **Lưu ảnh** để hiện ảnh PNG có thể nhấn giữ và lưu. Bấm **Chia sẻ Zalo / Facebook** để mở bảng chia sẻ của máy rồi chọn ứng dụng hoặc Lưu hình ảnh; người dùng tự hoàn tất gửi/đăng. Chỉ chia sẻ tệp PNG của trang ảnh hiện tại, không tự đăng bài và không chỉ gửi link website. Ứng dụng nhận tùy thiết bị, ứng dụng đã cài và hỗ trợ chia sẻ tệp của trình duyệt. Nếu không hỗ trợ hoặc bị chặn, tool mở ảnh và hướng dẫn lưu rồi đính kèm thủ công. Nên mở link bằng Safari/Chrome khi trình duyệt trong ứng dụng không hỗ trợ. Ảnh được chuẩn bị trước thao tác bấm; ảnh quá hạn, đổi sản phẩm/bố cục/trang/cửa hàng sẽ vô hiệu hóa lưu/chia sẻ đến khi cập nhật lại.

**Cập nhật 1.0.3:** giữ cả sản phẩm có và không giảm giá khi đọc danh mục. Mặc định hiển thị tất cả; chọn “Lọc giảm giá” để chỉ xem có giảm hoặc không ghi nhận giảm. Tìm cả tên đầy đủ có từ ngành hàng như “Điện thoại iPhone 18 Pro Max 256GB”. Danh sách model, tra phiên bản, xuất CSV, nội dung và ảnh đều hỗ trợ sản phẩm không giảm. Khi chưa có giá gốc từ nguồn, hiển thị rõ chưa đối chiếu; không tự tạo giá gốc hoặc mức giảm. Vẫn chỉ xếp kết quả đã xác nhận còn hàng tại Đà Nẵng, trong phạm vi danh mục nguồn đã đọc.

**Dùng trực tiếp trên web:** [Mở Radar ưu đãi](https://radar-uu-dai-tgdd-091226.topzone-8858.chatgpt.site). Cần tài khoản email được quản trị cấp quyền; không cần tải hay cài phần mềm. Kho mã nguồn GitHub là bản chia sẻ độc lập với quyền truy cập bản web.

**Bản Windows dùng ngay:** tải file ZIP trong [Releases](https://github.com/dohung712/radar-uu-dai/releases/latest), giải nén toàn bộ rồi mở `Mo-cong-cu.cmd`. Bản này kèm Node.js, không cần cài thêm. Có thể tải và gửi file ZIP cho người khác.

**Cập nhật 1.0.2:** tìm trên toàn bộ danh mục đã quét, không giới hạn trong 20 dòng hiển thị. Hỗ trợ từ khóa rời, `12/256GB`, `12GB/256GB`, và lỗi gõ `ultral`. Tra cứu thêm phiên bản của model khi tìm, giữ riêng mã, giá và màu từng phiên bản. Có 8 chiều sắp xếp theo tên, giá sau giảm, tiền giảm và % giảm; cũng có thể bấm tiêu đề cột. Nhập từ khóa sẽ bỏ lựa chọn model cũ, vẫn giữ ngành/nhóm/hãng. Tìm kiếm chỉ trong ngành/nhóm đã quét; không tự quét tất cả ngành. Từ khóa quá rộng sẽ yêu cầu thêm tên model để tra phiên bản đầy đủ.

Tool chạy trên máy để tìm sản phẩm giảm giá, kiểm tra tồn hàng tại Đà Nẵng, xuất danh sách Excel/CSV và tạo nội dung, ảnh truyền thông cho cửa hàng.

**Không cần tài khoản ChatGPT, gói ChatGPT trả phí, API key hoặc npm install.** Cần Internet để đọc giá, tồn hàng và ảnh sản phẩm từ Thế Giới Di Động. Nội dung được tạo theo mẫu, ảnh được dựng bằng canvas trên máy.

## Tải và mở trên Windows

1. Trên GitHub, bấm **Code → Download ZIP** rồi giải nén toàn bộ.
2. Cài **Node.js 24 trở lên** từ [nodejs.org](https://nodejs.org/) nếu máy chưa có. Mở lại cửa sổ PowerShell sau khi cài.
3. Nhấp đúp **Mo-cong-cu.cmd**. Tool tự dựng và mở trình duyệt tại **http://127.0.0.1:8787**.
4. Để tắt tool chạy nền, nhấp đúp **Tat-cong-cu.cmd**. Đóng trình duyệt không tự tắt tiến trình nền.

Không phải mở ChatGPT để dùng. Sau khi khởi động lại Windows, mở lại file `Mo-cong-cu.cmd`.

### Dùng PowerShell

Mở PowerShell trong thư mục đã giải nén:

```powershell
.\Mo-cong-cu.cmd
```

Hoặc dùng `Mo-cong-cu.ps1` nếu chính sách máy cho phép script. Không cần thay đổi ExecutionPolicy; file CMD là cách mở thay thế.

Dùng dòng lệnh trực tiếp:

```powershell
node scripts/start.mjs
node scripts/stop.mjs
```

Nếu cổng 8787 đang có một bản Radar khác chạy, tắt bản đó trước. Có thể chọn cổng riêng cho phiên PowerShell; dùng cùng giá trị khi mở và tắt:

```powershell
$env:RADAR_PORT = '8789'
node scripts/start.mjs
node scripts/stop.mjs
```

## Cách dùng

1. Chọn **Nhóm hàng** trước khi quét, ví dụ Sạc dự phòng, Tai nghe, Màn hình máy tính. Danh sách nhóm có sẵn ngay khi mở.
2. Bấm **Quét nhóm này**. Bỏ chọn nhóm để quét cả ngành; chọn tất cả ngành/nhóm để quét toàn bộ.
3. Lọc tiếp theo hãng, model, từ khóa. Chọn hiển thị 10, 20 hoặc 30 sản phẩm; xếp theo % giảm, tiền giảm, giá bán hoặc tên.
4. Bấm **Xuất danh sách đang lọc** để tải CSV (mở được trong Excel). Trong Excel, bật Dữ liệu → Bộ lọc; lưu thành XLSX nếu cần.
5. Tích chọn tối đa 30 sản phẩm, rồi chọn **Xuất ảnh danh sách** cho nhân viên, **Tạo nội dung** hoặc **Tạo ảnh truyền thông**.

Nội dung có mẫu bài đăng, tư vấn và giới thiệu. Ảnh Signature PNG 1080×1350 có ảnh sản phẩm thật, tên, giá gốc, giá sau giảm, mức giảm và địa chỉ. Chọn ảnh riêng từng sản phẩm hoặc bộ tối đa 4 sản phẩm/ảnh; bố cục tự điều chỉnh khi có 1–4 mẫu.

## Đổi cửa hàng cho người dùng khác

Mở **Chỉnh sửa thông tin cửa hàng**, thay tên, địa chỉ và số điện thoại/Zalo rồi lưu. Thông tin được lưu trong trình duyệt của người đó và áp dụng cho nội dung/ảnh mới.

Mặc định là TOPZONE – THẾ GIỚI DI ĐỘNG, 351 Nguyễn Hữu Thọ, P. Hòa Cường, Đà Nẵng (Ngã tư Phan Đăng Lưu).

**Phạm vi hiện tại vẫn là tồn hàng tại Đà Nẵng** theo địa giới của nguồn (có thể gồm địa bàn Quảng Nam cũ). Đổi địa chỉ cửa hàng không tự đổi tỉnh kiểm tra tồn. Chỉ ghi còn hàng tại chính cửa hàng khi nguồn xác nhận đúng địa chỉ.

## Cách dữ liệu hoạt động

- Quét thủ công, không tự quét mỗi 5 phút và không cài lịch chạy nền hằng ngày.
- Chỉ đọc nhóm/ngành đã chọn; đối chiếu các ứng viên dẫn đầu theo bộ lọc, không quét tồn tất cả sản phẩm cùng lúc.
- Tiền giảm = giá gốc − giá bán; % giảm = tiền giảm ÷ giá gốc × 100. Không cộng voucher, quà tặng, thu cũ hoặc điều kiện đặc biệt.
- Giá/tồn được kiểm tra lại trước khi tạo nội dung/ảnh. Kết quả máy chủ có thể đệm tối đa 2 phút; bản viết/ảnh quá 5 phút cần kiểm tra lại.
- Nguồn có thể thay đổi hoặc tạm lỗi. Tool hiển thị phần chưa xác minh và chênh lệch số lượng nguồn; không xem lỗi nguồn là hết hàng.
- Ảnh và dữ liệu sản phẩm lấy từ nguồn; đây là công cụ độc lập, không phải website chính thức của Thế Giới Di Động.

## Kiểm tra và phát triển

Không có thư viện bên ngoài. Node.js 24+:

```powershell
node scripts/build.mjs
node scripts/test-all.mjs
node scripts/validate-artifact.mjs
```

Bộ kiểm thử mặc định dùng dữ liệu giả lập, không gọi nguồn. `scripts/test.mjs` là kiểm thử trực tiếp có gọi mạng. Danh sách nhóm ban đầu ở `worker/scan-groups.mjs`; có thể cập nhật thủ công bằng `node scripts/discover-scan-groups.mjs` (sẽ đọc các danh mục nguồn).

Chạy ở chế độ hiện log trong terminal: `node scripts/dev.mjs` sau khi build. Log của chế độ chạy nền nằm trong `logs/server.log` và `logs/error.log`.

## Nội dung kho chia sẻ

Chỉ chứa mã nguồn, kiểm thử và hướng dẫn. Không chứa tài khoản, token, lịch sử Git của bản Sites, file cấu hình Sites, dữ liệu xuất của người dùng, nhật ký máy hoặc bộ Node.js cài riêng. Thư mục `runtime/`, `logs/`, `dist/` và `.env` được bỏ qua bằng `.gitignore`.

## Xếp hạng và lịch sử giá

- Nút **Top 50 giảm giá / Top 100 giảm giá** giữ bộ lọc hãng, nhóm hàng; chỉ xét giá bán thông thường có giảm so với giá gốc và xác nhận tồn Đà Nẵng. **Xem / dò thêm 50** nâng số kết quả (tối đa 1.000), chọn tối đa 30 sản phẩm mỗi lượt tạo ảnh/nội dung.
- **Biến động giá bán theo ngày** mặc định so với hôm qua, 50 tăng và 50 giảm theo số tiền hoặc phần trăm; dùng bộ lọc ngành, nhóm, hãng. Bấm so sánh sau khi quét, hoặc chọn ngày cụ thể trước hôm nay. Mỗi chiều có nút dò thêm 50; mỗi lượt kiểm tra tối đa 200 ứng viên/chiều. Số lượng thực tế tùy dữ liệu và tồn được xác nhận.
- Lưu giá bán cuối cùng ghi nhận trong từng ngày theo múi giờ Việt Nam, cùng mã sản phẩm. Không lấy giá gốc làm giá hôm qua, không coi thiếu bản ghi là 0, không suy đoán hay truy hồi lịch sử trước khi cài. Phạm vi so sánh là những nhóm/ngành đã quét; không tự quét nền.
- Bản web dùng D1 (migration drizzle/0001_price_history.sql), chia sẻ lịch sử giữa các thiết bị được cấp quyền. Bản độc lập dùng SQLite tại data/price-history.sqlite trên từng laptop, giữ sau khi đóng/mở; không tự đồng bộ với web. Không gửi file dữ liệu kèm mã nguồn hoặc bản đóng gói.
- Hôm nay phải có giá đã lưu và ngày đối chiếu phải có bản ghi cùng mã. Lần quét dùng bộ đệm tối đa 2 phút; lịch sử giữ đúng giờ đọc nguồn. Lỗi lưu lịch sử được báo riêng, không che giá đọc thành công. Giá hiện tại trong bảng là giá hôm nay đã ghi nhận, có giờ đọc; muốn mới hơn hãy quét lại.

## Quét Điện Máy Xanh khi cần

- Chọn **Nguồn quét giá → Điện Máy Xanh**, chọn ngành/nhóm rồi bấm **Quét**. Đổi nguồn chỉ tải danh mục lựa chọn, không tự quét giá và không mở bộ quét nền. Mặc định vẫn là Thế Giới Di Động.
- Hỗ trợ 30 danh mục điện máy/gia dụng đã đối chiếu API công khai: tủ lạnh, máy giặt, điều hòa, tivi, máy sấy, tủ đông/mát, bình nóng lạnh, máy rửa bát, lọc nước, nồi cơm, lọc khí, bếp, hút bụi/robot, nồi chiên, ấm siêu tốc, lò, xay ép, quạt, bàn là, sấy tóc và cây nước nóng lạnh. Các nhóm theo đúng phân loại nguồn. Các danh mục khác của DMX chưa nằm trong phạm vi này.
- Tồn Đà Nẵng đối chiếu bằng siteId=2; dữ liệu giá, chi tiết, cache và lịch sử tách khỏi TGDD (siteId=1). Migration 0002_dmx_prices.sql thêm bảng mới, giữ nguyên lịch sử TGDD. Đổi nguồn xóa kết quả/lựa chọn/bản nháp đang xem; cài đặt cửa hàng giữ nguyên.
- Giữ cách tính giá bán thông thường, không cộng voucher/quà/thu cũ hay lấy kịch bản ưu đãi theo giờ có điều kiện làm giá thường. Có thể tìm model không giảm giá; có nhóm (ví dụ tivi) có giá khuyến mãi theo kịch bản riêng nên bảng giá thường có thể không ghi nhận giảm.
- Top50/100, dò thêm, so sánh theo ngày, CSV, nội dung và PNG dùng nguồn đang chọn. CSV/nội dung/ảnh ghi rõ nguồn giá; địa chỉ mặc định của cửa hàng vẫn giữ nguyên. Giá DMX là giá tham khảo nguồn, cần xác nhận giá áp dụng tại cửa hàng trước khi tư vấn/chốt đơn.

## Quét nhanh theo ngành hàng

Giao diện chia ba bước: **1. Quét giá**, **2. Lọc và chọn sản phẩm**, **3. Tạo và xuất**. Mở từng bước từ thanh đầu trang. Ở bước 1, chọn nguồn và ngành để quét ngành đó. Ở bước 2, dùng nhóm hàng, hãng hoặc model để lọc kết quả, rồi chọn sản phẩm. Bước 3 có tạo nội dung, xuất ảnh và CSV. Cách này áp dụng cho cả TGDD và DMX.

## Vận hành bản web

- Nhân viên đăng nhập bằng email đã được duyệt và bấm **Quét** cho ngành cần xem. Lượt quét đọc lại giá hiện tại từ nguồn. Bảng vẫn có giá gốc gạch ngang, giá bán và mức giảm. Máy cũ và đối chiếu theo ngày dành cho quản trị.
- Quản trị vào **Quản trị Radar → Kết quả quét 06:00 và 21:10**, chọn lượt, nguồn và **Ưu đãi theo nhóm**, **Giá đã ghi nhận** hoặc **Giá tăng hoặc giảm**. Lượt 06:00 đối chiếu lượt 21:10 tối trước. Lượt 21:10 đối chiếu lượt 06:00 cùng ngày, ghép theo đúng nguồn và mã hàng hoặc mã máy cũ. Mục giá lưu vẫn dùng được khi thiếu lượt để đối chiếu.
- **Ưu đãi theo nhóm** lấy từ 2 đến 5 mục mỗi nhóm với mức giảm từ 20% so với giá gốc, xếp giảm dần theo phần trăm. Có thể xem chung ba nguồn hoặc lọc riêng. Máy cũ được tách thành một nhóm riêng. Cột biến động cho biết giá thay đổi bao nhiêu so với lượt trước, nếu có. Nhóm có ít hơn hai mục đạt ngưỡng không đưa vào danh sách.
- Lịch Sites chạy trên web mỗi ngày lúc 06:00 và 21:10 theo giờ Việt Nam, qua công cụ Site `radar_daily_scan`. Mỗi lượt đọc tất cả ngành hàng Radar hỗ trợ của TGDĐ, ĐMX và máy cũ ĐMX. Giá từng lượt lưu trên web trong 30 ngày. Trang quản trị hiển thị đang chạy, hoàn tất hoặc đọc chưa đủ, cùng các lỗi nguồn. Tồn hàng mới được kiểm tra bằng nút Quét trước khi tư vấn.

## Tài khoản mới và mật khẩu mặc định

Quản trị mở /admin, nhập email và bấm **Cấp quyền tài khoản**. Email mới được đăng nhập ngay bằng mật khẩu **123456**, quyền viewer; mật khẩu được lưu dạng hash với salt riêng. Email đang chờ kích hoạt hoặc đã thu hồi có nút **Cấp quyền · mật khẩu 123456**. Email đã active được giữ mật khẩu khi cấp lại qua biểu mẫu, không bị đặt lại ngoài ý muốn. Người dùng mở **Tài khoản → Đổi mật khẩu**, xác nhận mật khẩu hiện tại và tự chọn mật khẩu mới không trống, tối đa 128 ký tự, không yêu cầu độ dài 12 hoặc quy tắc chữ/số/ký hiệu. Đổi mật khẩu đăng xuất phiên cũ. Quên mật khẩu: quản trị tạo liên kết đặt lại riêng, có hạn 24 giờ. Tool không gửi email tự động.

## Lọc nhanh ưu đãi và phân khúc giá

Sau khi quét ngành, dùng các nút **% giảm từ 10/20/30/50%**, **tiền giảm từ 500 nghìn/1/2/5/10 triệu** và **giá bán dưới 1 triệu, 1–3, 3–5, 5–10, 10–20, 20–30 hoặc từ 30 triệu**. Mỗi hàng chọn một mức, các hàng và bộ lọc ngành/nhóm/hãng/model kết hợp theo điều kiện AND. Khoảng giá gồm cận dưới, không gồm cận trên. Lọc toàn bộ danh mục đã tải, không chỉ 20 dòng; không đọc lại danh mục khi chọn mức. Bấm **Bỏ lọc nhanh** để giữ ngành/nhóm/hãng và xóa ba điều kiện nhanh. CSV ghi các điều kiện đã dùng. Bộ lọc nhanh áp dụng bảng ưu đãi hiện tại; bảng biến động theo ngày vẫn dùng ngành/nhóm/hãng như mô tả tại đó.

## Điện Máy Xanh: có hàng theo lịch giao dưới 48 giờ

DMX được tính có hàng tại Đà Nẵng khi có cửa hàng xác nhận tồn, hoặc API logistics xác nhận cuối khung giao đến **351 Nguyễn Hữu Thọ, phường Hòa Cường, Đà Nẵng** trong **dưới 48 giờ** kể từ lúc kiểm tra. Mốc đúng 48 giờ không đạt. Dùng timestamp có múi giờ từ deliverySchedule, không suy đoán từ chữ “ngày mai” hoặc từ việc có giá bán. Khi không có cửa hàng, kiểm tra lịch giao một sản phẩm với giá bán thông thường; tái dùng metadata danh mục trong 2 phút để giảm yêu cầu.

Hàng giao nhanh có nhãn **Giao Đà Nẵng <48h**, không tạo cửa hàng giả và không được tính thành số cửa hàng. Bấm trạng thái để xem điểm nhận, khung giao và giờ kiểm tra; nội dung/ảnh/CSV ghi nhận hình thức này. Giá hàng hóa không tự cộng phí vận chuyển. Các lịch/chi phí là dự kiến của nguồn, cần xác nhận khi đặt đơn. Khi thiếu lịch rõ ràng, lỗi nguồn hoặc giao từ 48 giờ trở lên, không đưa vào diện có hàng theo giao nhanh. TGDD vẫn dùng tồn cửa hàng.

## Máy cũ ĐMX: giảm sâu và giảm giá thêm

- Các nút giảm nhanh hàng mới có **Trên 30%, Trên 40%, Trên 50%, Trên 60%** (so sánh >, không gồm mốc bằng). Trên điện thoại các mức phần trăm xuống dòng để thấy đủ.
- Mở tab **Máy cũ Điện Máy Xanh**, chọn ngành rồi **Quét máy cũ ngành này**. Chỉ đọc ngành đã chọn tại Đà Nẵng; phân trang theo model rồi đến từng máy có oldId riêng, quantity >0, không khóa, siteId=2, provinceId=1020, có cửa hàng. Không dùng giá thấp nhất của một nhóm máy để khẳng định một máy giảm thêm. Không xuất số IMEI/serial. Các máy không có mã riêng hoặc chưa xác nhận được tồn không được đưa vào so sánh này.
- Mặc định hiển thị khi (giá tham chiếu hàng mới − giá máy cũ) / giá tham chiếu >50% **và** (giá bán ngày đối chiếu − giá máy cũ) / giá bán ngày đối chiếu >10%. Cả hai điều kiện đều bắt buộc và so cùng oldId + productCode. Giá tham chiếu hàng mới và priceAfterPromotion lấy từ nguồn máy cũ.
- Ngày mặc định hôm qua theo giờ Việt Nam, được chọn ngày khác trước hôm nay. Thiếu bản ghi ngày cũ không suy đoán từ price2, lịch khuyến mãi tương lai hoặc máy khác. Có chế độ **Giảm >50% · thiếu lịch sử** và **Tất cả máy giảm >50% đã quét** để kiểm tra; các chế độ này không phải danh sách đạt cả hai điều kiện.
- Có lọc hãng, 50/100 dòng, xem thêm, dừng quét và CSV danh sách đang xem. Quét thủ công, không gửi thông báo hay tự đặt hàng. Máy cũ có cửa hàng Đà Nẵng được ghi rõ cửa hàng/tình trạng/bảo hành; không suy ra lịch giao 48h của hàng mới cho một máy cũ. Giá/tồn có giờ đọc, cache tối đa 2 phút.
- Migration 0003_used_prices.sql thêm lịch sử hằng ngày theo từng máy và bảng kết quả từng lượt quét, tách khỏi hàng mới. Kết quả mỗi thiết bị giữ theo mã lượt riêng để các lượt quét không ghi đè nhau. Kết quả lượt cũ được dọn sau vài ngày, lịch sử giá ngày vẫn giữ để đối chiếu. Ngày đầu chưa thể báo giảm thêm nếu không có dữ liệu ngày trước.

## Hai mục xuất ảnh và thông tin nhân viên

- **1. Ảnh triển khai nội bộ**: bảng giá 10/20/30 máy mỗi ảnh, giữ đủ tên và các mức giá. Không cần ảnh sản phẩm để xuất bảng.
- **2. Ảnh truyền thông**: một sản phẩm/ảnh nổi bật hoặc tối đa 4 sản phẩm/ảnh, dùng ảnh từ đúng trường hình nguồn của từng mã sản phẩm. Khối giá khuyến mãi lớn, có giá gốc, số tiền / phần trăm giảm và địa chỉ cửa hàng. Bản truyền thông thiếu ảnh nguồn của sản phẩm trên trang sẽ chưa cho tải/chia sẻ; cập nhật lại hoặc dùng bản nội bộ. Không thay bằng ảnh sản phẩm khác.
- Trong cửa sổ xuất ảnh có **Tên nhân viên**, **Điện thoại/Zalo**; dữ liệu tự lưu tại trình duyệt hiện dùng, độc lập với cấu hình cửa hàng. Chọn **Thêm thời gian chương trình** và nhập nội dung khi cần. Không tự thêm hạn khuyến mãi chưa được xác nhận. Thay đổi thông tin sẽ cập nhật ảnh xem trước và vô hiệu bản PNG cũ đến khi ảnh mới sẵn sàng.
- Mẫu ảnh là PNG 1080x1350 cho Facebook/Zalo. Lưu ảnh, tải PNG và chia sẻ hệ thống vẫn giữ cách hoạt động trước đó. Không dùng API tạo ảnh trả phí.
- Thiết kế truyền thông dùng nền vàng, khối giá hồng, hình sản phẩm lớn và chân trang đen ghi địa chỉ. Bỏ câu trang trí, nguồn/giờ đọc giá và đoạn chú thích dài khỏi ảnh đăng; thông tin kiểm tra vẫn có trong tool và bảng nội bộ. Để trống liên hệ thì không in dòng mời liên hệ mặc định. Mẫu tham khảo chỉ định hướng bố cục, không tự thêm ưu đãi hoặc ngày chương trình từ ảnh mẫu.
