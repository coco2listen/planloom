import Darwin
import Foundation
import UserNotifications

let arguments = Array(CommandLine.arguments.dropFirst())
let center = UNUserNotificationCenter.current()

func systemTime(_ name: String) -> Double? {
    var time = timeval()
    var size = MemoryLayout<timeval>.size
    guard sysctlbyname(name, &time, &size, nil, 0) == 0 else { return nil }
    return Double(time.tv_sec) + Double(time.tv_usec) / 1_000_000
}

func eligibleNow(_ deadline: Double) -> Bool {
    let age = Date().timeIntervalSince1970 - deadline
    guard age >= 0 && age <= 2 else { return false }
    if let sleep = systemTime("kern.sleeptime"), let wake = systemTime("kern.waketime") {
        return !(sleep <= deadline && deadline < wake)
    }
    return true
}

Task {
    do {
        switch arguments {
        case [], ["authorize"]:
            let granted = try await center.requestAuthorization(options: [.alert, .sound])
            print(granted ? "authorized" : "denied")
        case _ where arguments.count == 4 && arguments[0] == "deliver":
            guard let millis = Double(arguments[2]), millis.isFinite else { exit(64) }
            guard eligibleNow(millis / 1000) else { exit(12) }
            switch await center.notificationSettings().authorizationStatus {
            case .authorized: break
            case .notDetermined: exit(10)
            case .denied: exit(11)
            default: exit(13)
            }
            guard eligibleNow(millis / 1000) else { exit(12) }
            let content = UNMutableNotificationContent()
            content.title = arguments[3]
            content.body = "原定时段已结束，计时仍在继续。"
            content.sound = .default
            try await center.add(UNNotificationRequest(identifier: arguments[1], content: content, trigger: nil))
        case ["status"]:
            print((await center.notificationSettings()).authorizationStatus.rawValue)
        case ["delivered"]:
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions.insert(.withFractionalSeconds)
            let notifications = await center.deliveredNotifications()
            let evidence = notifications.sorted { $0.date < $1.date }.map {
                ["id": $0.request.identifier, "title": $0.request.content.title, "deliveredAt": formatter.string(from: $0.date)]
            }
            print(String(decoding: try JSONSerialization.data(withJSONObject: evidence, options: [.sortedKeys]), as: UTF8.self))
        default:
            exit(64)
        }
        exit(0)
    } catch {
        FileHandle.standardError.write(Data("Planloom notification: \(error)\n".utf8))
        exit(1)
    }
}

dispatchMain()
