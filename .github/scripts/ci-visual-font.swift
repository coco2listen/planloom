import CoreText
import Foundation

// Chromium 的像素基线使用 PingFang SC 的三个字重。
let faces = ["PingFangSC-Regular", "PingFangSC-Medium", "PingFangSC-Semibold"]

@discardableResult
func reportFonts(_ phase: String) -> Bool {
    var foundAll = true
    for face in faces {
        let font = CTFontCreateWithName(face as CFString, 14, nil)
        let match = CTFontCopyPostScriptName(font) as String
        let version = CTFontCopyName(font, kCTFontVersionNameKey) as String? ?? "?"
        let url = CTFontCopyAttribute(font, kCTFontURLAttribute) as? URL
        print("\(phase) \(face): \(match), \(version), \(url?.path ?? "?")")
        foundAll = foundAll && match == face
    }
    return foundAll
}

reportFonts("Before")
let descriptors = faces.map { name in
    CTFontDescriptorCreateWithAttributes([
        kCTFontNameAttribute as String: name,
        kCTFontDownloadableAttribute as String: true,
    ] as CFDictionary)
}
let finished = DispatchSemaphore(value: 0)
let started = CTFontDescriptorMatchFontDescriptorsWithProgressHandler(descriptors as CFArray, nil) { state, progress in
    if state == .didFailWithError {
        let details = progress as NSDictionary
        print("CoreText: \(String(describing: details[kCTFontDescriptorMatchingError as String]))")
    }
    if state == .didFinish {
        finished.signal()
    }
    return true
}

guard started, finished.wait(timeout: .now() + .seconds(150)) == .success, reportFonts("After") else {
    FileHandle.standardError.write(Data("无法为 Chromium 像素验证加载 PingFang SC。\n".utf8))
    exit(1)
}
