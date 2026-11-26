import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import {
  registrationDb,
  registrationSession,
  sameOrigin,
  signRegistrationToken,
} from "@/server/registrations";

export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const session = registrationSession(req);
    if (!sameOrigin(req) || !session || !ObjectId.isValid(session.userId))
      return NextResponse.json(
        { error: "Entre novamente como Admin ou Dirigente." },
        { status: 403, headers },
      );
    const db = await registrationDb();
    const user = await db
      .collection("users")
      .findOne(
        { _id: new ObjectId(session.userId) },
        { projection: { nivelAcess: 1 } },
      );
    if (!user || !["Admin", "Dirigente"].includes(user.nivelAcess))
      return NextResponse.json(
        { error: "Sem permissão para publicar notícias." },
        { status: 403, headers },
      );
    return NextResponse.json(
      {
        ticket: signRegistrationToken({
          scope: "news-storage-upload",
          nonce: randomUUID(),
          expires: Date.now() + 120000,
        }),
      },
      { headers },
    );
  } catch {
    return NextResponse.json(
      { error: "Não foi possível autorizar o upload." },
      { status: 503, headers },
    );
  }
}
