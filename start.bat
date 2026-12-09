@echo off
chcp 65001 >nul
title منظومة السويدي لأذونات خروج الطلاب - El Sewedy Permission System
color 0b

echo ===============================================================================
echo       مدرسة السويدي الدولية للتكنولوجيا التطبيقية والبرمجيات
echo       نظام إدارة أذونات خروج الطلاب - El Sewedy Permission System
echo ===============================================================================
echo.
echo [1/3] جاري الدخول لمجلد المنظومة...
cd /d "C:\Users\fakher\.gemini\antigravity\scratch\elsewedy-permission-system"

echo [2/3] جاري فتح الموقع في المتصفح...
start http://localhost:3000

echo [3/3] جاري تشغيل خادم التطبيق وقاعدة البيانات...
echo.
echo ===============================================================================
echo  المنظومة تعمل الآن على: http://localhost:3000
echo  (يرجى ترك هذه النافذة مفتوحة أثناء استخدام الموقع)
echo ===============================================================================
echo.
echo الحسابات التجريبية السريعة (كلمة المرور للجميع: password123):
echo   - مدير النظام (Admin): admin
echo   - شؤون الطلاب (Student Affairs): affairs
echo   - الأخصائي الاجتماعي (Social Worker): social
echo   - الأخصائي النفسي (Psychologist): psychologist
echo   - معلم الفصل (Class Teacher J2): teacher_j2
echo   - مهندس الفصل (Class Engineer J2): engineer_j2
echo   - مسؤول الأمن والبوابة (Security Guard): security
echo   - حساب الطالب (Student): DECI4S-S-516165
echo ===============================================================================
echo.

node server/index.js
pause
