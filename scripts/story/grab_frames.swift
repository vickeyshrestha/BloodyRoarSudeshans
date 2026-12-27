import AVFoundation
import AppKit
let a=AVURLAsset(url:URL(fileURLWithPath:CommandLine.arguments[1])); let out=CommandLine.arguments[2]
let g=AVAssetImageGenerator(asset:a); g.appliesPreferredTrackTransform=true; g.requestedTimeToleranceBefore = .zero; g.requestedTimeToleranceAfter = .zero
for t in CommandLine.arguments.dropFirst(3) { let c=try! g.copyCGImage(at:CMTime(seconds:Double(t)!,preferredTimescale:600),actualTime:nil); try! NSBitmapImageRep(cgImage:c).representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:"\(out)/p\(t).png")) }
