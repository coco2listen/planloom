import CoreText
import Foundation

// Chromium 的像素基线使用 PingFang SC 的三个字重。
let faces = ["PingFangSC-Regular", "PingFangSC-Medium", "PingFangSC-Semibold"]

func missingFonts() -> [String] {
    faces.filter { face in
        let font = CTFontCreateWithName(face as CFString, 14, nil)
        let match = CTFontCopyPostScriptName(font) as String
        let version = CTFontCopyName(font, kCTFontVersionNameKey) as String? ?? "?"
        let descriptor = CTFontCopyFontDescriptor(font)
        let downloaded = CTFontDescriptorCopyAttribute(descriptor, kCTFontDownloadedAttribute) as? Bool ?? false
        print("\(face): \(match), \(version), downloaded=\(downloaded)")
        return match != face || !downloaded
    }
}

var missing = missingFonts()
if !missing.isEmpty && CommandLine.arguments.dropFirst().contains("--download") {
    let descriptors = missing.map { face in
        CTFontDescriptorCreateWithAttributes([
            kCTFontNameAttribute as String: face,
            kCTFontDownloadableAttribute as String: true,
        ] as CFDictionary)
    }
    let finished = DispatchSemaphore(value: 0)
    let started = CTFontDescriptorMatchFontDescriptorsWithProgressHandler(descriptors as CFArray, nil) { state, parameters in
        if state == .didFailWithError {
            print("PingFang SC 下载失败：\(parameters)")
            finished.signal()
            return false
        }
        if state == .didFinish { finished.signal() }
        return true
    }
    if started && finished.wait(timeout: .now() + 120) == .timedOut {
        FileHandle.standardError.write(Data("等待 PingFang SC 下载超时。\n".utf8))
    }
    missing = missingFonts()
}

if !missing.isEmpty {
    FileHandle.standardError.write(Data("视觉验证需要下载版 PingFang SC：\(missing.joined(separator: ", "))。\n".utf8))
    exit(1)
}
