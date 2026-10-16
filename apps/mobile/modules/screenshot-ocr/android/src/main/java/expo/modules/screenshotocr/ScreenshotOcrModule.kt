package expo.modules.screenshotocr

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Reads the text in a screenshot with ML Kit. Everything runs on the device;
// the image is never uploaded.
class ScreenshotOcrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ScreenshotOcr")

    AsyncFunction("recognize") { uri: String, promise: Promise ->
      val image = try {
        val context = appContext.reactContext ?: throw IllegalStateException("No context")
        InputImage.fromFilePath(context, Uri.parse(uri))
      } catch (e: Exception) {
        promise.reject(CodedException("ERR_IMAGE", "Could not read that image.", e))
        null
      } ?: return@AsyncFunction

      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer.process(image)
        .addOnSuccessListener { result ->
          val lines = result.textBlocks.flatMap { it.lines }.mapNotNull { line ->
            val box = line.boundingBox ?: return@mapNotNull null
            mapOf(
              "text" to line.text,
              "x" to box.left,
              "y" to box.top,
              "width" to box.width(),
              "height" to box.height(),
            )
          }
          promise.resolve(mapOf("width" to image.width, "height" to image.height, "lines" to lines))
        }
        .addOnFailureListener { e ->
          promise.reject(CodedException("ERR_OCR", e.message ?: "Could not read that screenshot.", e))
        }
        .addOnCompleteListener { recognizer.close() }
    }
  }
}
