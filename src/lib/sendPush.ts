import webpush from "web-push";

webpush.setVapidDetails(
  process.env.VAPID_EMAIL!,
  process.env.VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

export async function sendPush(
  subscription: any,
  title: string,
  body: string
) {
  try {
    await webpush.sendNotification(
      subscription,
      JSON.stringify({
        title,
        body,
      })
    );
  } catch (e) {
    console.error(e);
  }
}