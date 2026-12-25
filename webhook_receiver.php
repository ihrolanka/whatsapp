<?php
/**
 * Sample PHP Webhook Receiver for WhatsApp CRM
 * Whenever a customer sends a message on WhatsApp, this script receives it!
 */

$input = file_get_contents("php://input");
$data = json_decode($input, true);

if ($data) {
    $senderPhone = $data['from'];     // Customer phone number
    $messageText = $data['message'];  // Customer message text
    $timestamp   = $data['timestamp'];// Message timestamp

    // Example: Log to a file (or save to MySQL database)
    $logEntry = "[" . date("Y-m-d H:i:s") . "] From: +{$senderPhone} | Message: {$messageText}\n";
    file_put_contents(__DIR__ . "/customer_chats.log", $logEntry, FILE_APPEND);

    // Optional: Save to MySQL database for CRM
    /*
    $db = new mysqli("localhost", "root", "", "my_crm_db");
    $stmt = $db->prepare("INSERT INTO whatsapp_messages (phone, message, received_at) VALUES (?, ?, NOW())");
    $stmt->bind_param("ss", $senderPhone, $messageText);
    $stmt->execute();
    */

    http_response_code(200);
    echo json_encode(["status" => "received"]);
} else {
    http_response_code(400);
    echo json_encode(["status" => "no_data"]);
}
?>
