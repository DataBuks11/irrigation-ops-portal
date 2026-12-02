import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const key = (process.env.DEEPGRAM_API_KEY || "").trim();
  const configured = Boolean(key && !key.includes("your-deepgram-api-key"));
  return NextResponse.json({ configured });
}

export async function POST(request: Request) {
  const deepgramKey = (process.env.DEEPGRAM_API_KEY || "").trim();
  if (!deepgramKey || deepgramKey.includes("your-deepgram-api-key")) {
    return NextResponse.json(
      { error: "Voice transcription service is not configured yet." },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const audio = formData.get("audio");
    const language = String(formData.get("language") || "en-IN");

    if (!audio || !(audio instanceof Blob) || audio.size === 0) {
      return NextResponse.json(
        { error: "No audio recording received. Please tap the mic and speak clearly." },
        { status: 400 }
      );
    }

    const arrayBuffer = await audio.arrayBuffer();
    const rawContentType = (audio.type || "audio/webm").split(";")[0].trim() || "audio/webm";
    const dgLanguage = language === "hi-IN" ? "multi" : "en-IN";

    const params = new URLSearchParams({
      model: "nova-3",
      language: dgLanguage,
      smart_format: "true",
      punctuate: "true",
    });

    const dgResponse = await fetch(
      `https://api.deepgram.com/v1/listen?${params.toString()}`,
      {
        method: "POST",
        headers: {
          Authorization: `Token ${deepgramKey}`,
          "Content-Type": rawContentType,
        },
        body: Buffer.from(arrayBuffer),
      }
    );

    if (!dgResponse.ok) {
      return NextResponse.json(
        { error: "Could not process voice recording right now. Please try again or type below." },
        { status: 502 }
      );
    }

    const result = (await dgResponse.json()) as {
      results?: {
        channels?: Array<{
          alternatives?: Array<{
            transcript?: string;
            confidence?: number;
          }>;
        }>;
      };
    };

    const alt = result.results?.channels?.[0]?.alternatives?.[0];
    const transcript = (alt?.transcript || "").trim();

    if (!transcript) {
      return NextResponse.json({
        transcript: "",
        notice: "No clear speech was detected. Please tap the mic and speak closer or type below.",
      });
    }

    return NextResponse.json({
      transcript,
      confidence: alt?.confidence ?? null,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to process voice recording right now. Please try again." },
      { status: 500 }
    );
  }
}
