import CoreText
import Foundation

// Chromium 的像素基线使用 PingFang SC 的三个字重。
let faces = ["PingFangSC-Regular", "PingFangSC-Medium", "PingFangSC-Semibold"]

let missing = faces.filter { face in
    let font = CTFontCreateWithName(face as CFString, 14, nil)
    let match = CTFontCopyPostScriptName(font) as String
    let version = CTFontCopyName(font, kCTFontVersionNameKey) as String? ?? "?"
    let descriptor = CTFontCopyFontDescriptor(font)
    let downloaded = CTFontDescriptorCopyAttribute(descriptor, kCTFontDownloadedAttribute) as? Bool ?? false
    print("\(face): \(match), \(version), downloaded=\(downloaded)")
    return match != face || !downloaded
}

if !missing.isEmpty {
    FileHandle.standardError.write(Data("视觉验证需要下载版 PingFang SC：\(missing.joined(separator: ", "))。\n".utf8))
    exit(1)
}
