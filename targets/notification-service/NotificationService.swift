import UserNotifications

/// Adds the picture of a notification. Android shows it by itself; on iPhone it takes this extension.
///
/// Expo's push service tells this extension about the picture in the payload (`richContent.image`, which arrives under
/// `body` as `_richContent`). Blac's own backend also repeats the link as `imageUrl` in the notification's data, so a
/// change in how Expo names things does not lose the picture. A message with no picture is passed on untouched.
class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var bestAttempt: UNMutableNotificationContent?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    self.contentHandler = contentHandler
    let content = (request.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
    bestAttempt = content

    guard let url = NotificationService.imageURL(in: request.content.userInfo) else {
      contentHandler(content)
      return
    }
    download(url) { attachment in
      if let attachment = attachment {
        content.attachments = [attachment]
      }
      contentHandler(content)
    }
  }

  /// Time is up: show the notification without the picture rather than not at all.
  override func serviceExtensionTimeWillExpire() {
    if let handler = contentHandler, let content = bestAttempt {
      handler(content)
    }
  }

  /// The picture's address, from wherever the payload carries it. Only https links are used.
  static func imageURL(in userInfo: [AnyHashable: Any]) -> URL? {
    let body = userInfo["body"] as? [String: Any]
    let candidates: [String?] = [
      (body?["_richContent"] as? [String: Any])?["image"] as? String,
      (body?["richContent"] as? [String: Any])?["image"] as? String,
      (userInfo["richContent"] as? [String: Any])?["image"] as? String,
      body?["imageUrl"] as? String,
      userInfo["imageUrl"] as? String,
    ]
    for case let text? in candidates {
      if let url = URL(string: text), url.scheme?.lowercased() == "https" {
        return url
      }
    }
    return nil
  }

  private func download(_ url: URL, completion: @escaping (UNNotificationAttachment?) -> Void) {
    var request = URLRequest(url: url)
    request.timeoutInterval = 20  // iOS gives an extension about 30 seconds in all
    URLSession.shared.downloadTask(with: request) { location, response, _ in
      guard let location = location,
        (response as? HTTPURLResponse).map({ (200..<300).contains($0.statusCode) }) ?? false
      else {
        completion(nil)
        return
      }
      // iOS decides what the file is from its extension, so keep the link's own (ours end in .jpg)
      let ext = url.pathExtension.isEmpty ? "jpg" : url.pathExtension
      let target = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("\(UUID().uuidString).\(ext)")
      do {
        try FileManager.default.moveItem(at: location, to: target)
        completion(try UNNotificationAttachment(identifier: "image", url: target, options: nil))
      } catch {
        completion(nil)
      }
    }.resume()
  }
}
