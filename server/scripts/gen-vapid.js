import webpush from 'web-push';

const vapidKeys = webpush.generateVAPIDKeys();

console.log('========================================');
console.log('Generated VAPID Keys for EventOS Web Push');
console.log('========================================');
console.log(`VAPID_PUBLIC_KEY=${vapidKeys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${vapidKeys.privateKey}`);
console.log('VAPID_SUBJECT=mailto:admin@example.com');
console.log('========================================');
console.log('Copy the keys above into your server/.env file.');

