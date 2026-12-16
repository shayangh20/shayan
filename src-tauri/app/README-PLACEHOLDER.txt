# محتویات این پوشه‌ها هنگام build تولید می‌شوند (workflow گیت‌هاب یا build-windows.bat):
#   app/     → خروجی next build استندالون (server.js + node_modules + public + .next)
#   node/    → node.exe ویندوزی پرتابل
#   tools/   → prisma CLI برای ارتقای خودکار دیتابیس هنگام آپدیت برنامه
#   seed/    → custom.db اولیه (با اسکیمای روز و حسابهای نمونه)
#   prisma/  → schema.prisma برای مقایسهٔ نسخهٔ اسکیما و ارتقا
#
# این فایل نگهبان است تا پوشه‌ها خالی نباشند؛ اسکریپت بیلد محتوایشان را عوض می‌کند.
