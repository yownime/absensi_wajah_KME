import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { engineLogs, limbahLogs } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import crypto from "crypto";

function getOpIndex(hourStr: string): number {
  const h = parseInt(hourStr.split(":")[0], 10);
  return (h - 7 + 24) % 24;
}

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { department, date, data } = await req.json();

    if (!department || !date || !data) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (department !== "engine" && department !== "limbah") {
      return NextResponse.json({ error: "Invalid department" }, { status: 400 });
    }

    const table = department === "engine" ? engineLogs : limbahLogs;
    const today = new Date().toISOString().split("T")[0];
    const currentOpIndex = (new Date().getHours() - 7 + 24) % 24;

    // Only allow saving hours that haven't passed yet for today's date
    const insertData = [];
    for (const [hour, params] of Object.entries(data)) {
      const paramEntries = Object.entries(params as Record<string, unknown>).filter(
        ([, v]) => v !== undefined && v !== ""
      );
      if (paramEntries.length === 0) continue;

      if (date === today && getOpIndex(hour) < currentOpIndex) {
        // Past hour: skip so missed hours remain empty and existing DB rows stay untouched
        continue;
      }

      // Delete existing row for this date + hour before inserting updated values
      await db
        .delete(table)
        .where(and(eq(table.date, date), eq(table.hour, hour)));

      insertData.push({
        id: crypto.randomUUID(),
        userId,
        date,
        hour,
        ...(params as any),
      });
    }

    if (insertData.length > 0) {
      await db.insert(table).values(insertData);
    }

    return NextResponse.json({ success: true, message: "Data saved successfully" });
  } catch (error) {
    console.error("Error saving logsheet:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
