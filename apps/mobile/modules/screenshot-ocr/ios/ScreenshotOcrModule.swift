import ExpoModulesCore
import UIKit
import Vision

// Reads the text in a screenshot with Apple Vision. Everything runs on the
// device; the image is never uploaded.
public class ScreenshotOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ScreenshotOcr")

    // Async functions run off the main thread, so the synchronous Vision call is fine here.
    AsyncFunction("recognize") { (uri: URL) throws -> [String: Any] in
      guard let data = try? Data(contentsOf: uri),
            let image = UIImage(data: data),
            let cgImage = image.cgImage else {
        throw ImageLoadException()
      }
      let width = Double(cgImage.width)
      let height = Double(cgImage.height)

      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      // Merchant names and amounts aren't dictionary words.
      request.usesLanguageCorrection = false

      try VNImageRequestHandler(cgImage: cgImage, options: [:]).perform([request])

      let lines: [[String: Any]] = (request.results ?? []).compactMap { observation in
        guard let text = observation.topCandidates(1).first?.string else { return nil }
        // Vision boxes are normalized with the origin at the bottom left.
        let box = observation.boundingBox
        return [
          "text": text,
          "x": Double(box.minX) * width,
          "y": Double(1 - box.maxY) * height,
          "width": Double(box.width) * width,
          "height": Double(box.height) * height,
        ]
      }
      return ["width": width, "height": height, "lines": lines]
    }
  }
}

final class ImageLoadException: Exception {
  override var reason: String {
    "Could not read that image."
  }
}
