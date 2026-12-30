import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { checkRole } from "@/lib/auth";
import { db } from "@/db";
import { engineLogs, limbahLogs } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export async function GET(req: Request) {
  try {
    const isAdmin = await checkRole("admin");
    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const department = searchParams.get("department") === "limbah" ? "limbah" : "engine";
    const date = searchParams.get("date") || new Date().toISOString().split("T")[0];

    const table = department === "engine" ? engineLogs : limbahLogs;

    // Fetch records for the requested date and recent available dates in parallel
    const [records, recentRows, clerkUsers] = await Promise.all([
      db.select().from(table).where(eq(table.date, date)),
      db
        .selectDistinct({ date: table.date })
        .from(table)
        .orderBy(desc(table.date))
        .limit(10),
      clerkClient().then((c) => c.users.getUserList({ limit: 100 })),
    ]);

    const userMap = new Map<string, { name: string; email: string }>();
    for (const u of clerkUsers.data) {
      const name =
        `${u.firstName || ""} ${u.lastName || ""}`.trim() ||
        u.emailAddresses[0]?.emailAddress ||
        "Unknown";
      userMap.set(u.id, {
        name,
        email: u.emailAddresses[0]?.emailAddress || "-",
      });
    }

    const data: Record<string, Record<string, string>> = {};
    const operatorsByHour: Record<string, { name: string; email: string }> = {};
    const operatorSet = new Set<string>();

    for (const record of records) {
      const { hour, id, userId, date: _d, createdAt, ...params } = record;
      const cleanParams: Record<string, string> = {};
      for (const [k, v] of Object.entries(params)) {
        if (v !== null && v !== undefined) {
          cleanParams[k] = String(v);
        }
      }
      data[hour] = cleanParams;

      const op = userMap.get(userId) || { name: userId, email: "-" };
      operatorsByHour[hour] = op;
      operatorSet.add(op.name);
    }

    return NextResponse.json({
      success: true,
      department,
      date,
      data,
      operatorsByHour,
      operators: Array.from(operatorSet),
      recentDates: recentRows.map((r) => r.date),
    });
  } catch (error) {
    console.error("Error fetching admin logsheets:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
