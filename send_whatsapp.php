<?php
/**
 * Sample PHP Script to Send WhatsApp Message from Website / CRM
 * You can call this from any PHP file, registration script, or contact form!
 */

function sendWhatsAppMessage($phone, $message) {
    $apiUrl = "http://localhost:3000/send-message";

    $data = json_encode([
        "phone" => $phone,
        "message" => $message
    ]);

    $ch = curl_init($apiUrl);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, "POST");
    curl_setopt($ch, CURLOPT_POSTFIELDS, $data);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Content-Type: application/json",
        "Content-Length: " . strlen($data)
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return [
        "statusCode" => $httpCode,
        "result" => json_decode($response, true)
    ];
}

// --- TEST EXAMPLE ---
// Example 1: Website Registration Message
$mobileNumber = "919876543210"; // Replace with recipient phone number
$messageBody = "Hello Ramesh! Thank you for registering on our website. Your account is now active! 🎉";

// Send message
$result = sendWhatsAppMessage($mobileNumber, $messageBody);

header("Content-Type: application/json");
echo json_encode($result, JSON_PRETTY_PRINT);
?>
