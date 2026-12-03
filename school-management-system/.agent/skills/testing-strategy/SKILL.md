---
name: testing-strategy
description: "Chiến lược kiểm thử: unit, integration, e2e và độ phủ hợp lý"
---

# Chiến lược test
1. Kim tự tháp: nhiều unit test (nhanh), vừa integration (API + CSDL), ít e2e (luồng chính).
2. Ưu tiên test: logic nghiệp vụ, tính toán, phân quyền, đường lỗi và trường hợp biên.
3. Mỗi test: tên mô tả hành vi, một ý chính, độc lập, không phụ thuộc thứ tự chạy.
4. Dữ liệu test dựng bằng factory/fixture, CSDL test tách khỏi CSDL thật.
5. Báo cáo: số test, phần đã phủ, phần còn hổng và vì sao.
