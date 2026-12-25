# 🚀 WhatsApp 24/7 REST API Server & AI Bot (No Meta API)

இது Google Chrome அல்லது பிரவுசரை திறக்காமல், பின்னணியில் (Background-ல்) 24/7 இயங்கக்கூடிய ஒரு **தனித்துவமான REST API Server**. 

---

## 🌟 இதன் முக்கிய சிறப்பம்சங்கள் (Why this is Best for CRM):

1. **Zero Browser Needed (பிரவுசரே தேவையில்லை)**:
   - Chrome திறக்கத் தேவையில்லை. வெறும் 40MB RAM-ல் background-ல் ஓடும்.
2. **ஒரே ஒரு முறை QR Scan**:
   - ஒருமுறை QR Code scan செய்தால் போதும் (`auth_session` ஃபோல்டரில் keys சேமிக்கப்படும்).
   - PC ரீஸ்டார்ட் ஆனாலும் மீண்டும் தானாகவே WhatsApp உடன் Reconnect ஆகிவிடும்!
3. **Website / CRM Integration**:
   - உங்கள் Website-ல் யாராவது Register செய்தால், PHP மூலம் உடனடியாக WhatsApp மெசேஜ் அனுப்பலாம்.
4. **Google Gemini AI Auto-Reply**:
   - கஸ்டமர் அனுப்பும் கேள்விகளுக்கு Google Gemini AI தானாகவே மனிதர் போல 24/7 பதில் சொல்லும்.
5. **Webhook Support**:
   - வாடிக்கையாளர் அனுப்பும் மெசேஜ்களை உங்கள் PHP CRM Database-க்கு அனுப்பும் வசதி.

---

## 🚀 எப்படி இயக்குவது (How to Run)?

### முறை 1: 1-Click Startup
- இந்த ஃபோல்டரில் உள்ள **`start_server.bat`** ஃபைலை Double Click செய்யவும்!

### முறை 2: Terminal மூலம்
```bash
cd whatsapp-api-server
node server.js
```

சர்வர் தொடங்கியதும்:
1. பிரவுசரில் **`http://localhost:3000`** பக்கத்தைத் திறக்கவும்.
2. திரையில் தெரியும் QR Code-ஐ உங்கள் மொபைல் WhatsApp-ல் (**Linked Devices** ➡️ **Link a device**) scan செய்யவும்.
3. உடனடியாக **"✅ CONNECTED & READY"** என்று மாறிவிடும்!

---

## 📤 Website / PHP-ல் இருந்து Message அனுப்புவது எப்படி?

உங்கள் PHP ஃபைலில் இருந்து இந்த API-க்கு ஒரு POST request அனுப்பினால் போதும்:

```php
$apiUrl = "http://localhost:3000/send-message";

$data = json_encode([
    "phone" => "919876543210",
    "message" => "வணக்கம்! உங்கள் Account வெற்றிகரமாக உருவாக்கப்பட்டது."
]);

$ch = curl_init($apiUrl);
curl_setopt($ch, CURLOPT_POSTFIELDS, $data);
curl_setopt($ch, CURLOPT_HTTPHEADER, ["Content-Type: application/json"]);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
$result = curl_exec($ch);
curl_close($ch);
```

டெஸ்ட் செய்து பார்க்க [send_whatsapp.php](file:///c:/Users/ASUS/Desktop/xampp/htdocs/datas/whatsapp-api-server/send_whatsapp.php) ஃபைலைப் பார்க்கவும்.
