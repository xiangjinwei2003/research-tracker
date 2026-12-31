/**
 * 本机语音识别的小程序：读一个音频文件，把识别出的文字写到标准输出。
 * 用 macOS 26 起自带的 SpeechTranscriber，在本机运行，录音不离开电脑。
 * 中文模型没有安装时由系统下载一次。
 */
export const SPEECH_TOOL_SOURCE = `import AVFoundation
import Foundation
import Speech

struct Failure: Error, CustomStringConvertible {
  let description: String
}

@main struct Main {
  static func main() async {
    do {
      print(try await transcribe(CommandLine.arguments[1]))
    } catch {
      FileHandle.standardError.write(Data(String(describing: error).utf8))
      exit(1)
    }
  }

  static func transcribe(_ path: String) async throws -> String {
    guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: "zh_CN"))
    else { throw Failure(description: "这台电脑不支持中文语音识别") }
    let transcriber = SpeechTranscriber(locale: locale, preset: .transcription)
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
      try await request.downloadAndInstall()
    }
    let analyzer = SpeechAnalyzer(modules: [transcriber])
    async let text = transcriber.results.reduce(into: "") { $0 += String($1.text.characters) }
    let file = try AVAudioFile(forReading: URL(fileURLWithPath: path))
    if let end = try await analyzer.analyzeSequence(from: file) {
      try await analyzer.finalizeAndFinish(through: end)
    } else {
      await analyzer.cancelAndFinishNow()
    }
    return try await text
  }
}
`
