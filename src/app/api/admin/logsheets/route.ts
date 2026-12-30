import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { checkRole } from "@/lib/auth";
import { db } from "@/db";
import { engineLogs, limbahLogs, attendances } from "@/db/schema";
import { desc, eq, and, gte, lt } from "drizzle-orm";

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

    const dayStart = new Date(`${date}T00:00:00`);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

    // Fetch records for the requested date, recent available dates, attendances, and Clerk users in parallel
    const [records, recentRows, dayAttendances, clerkUsers] = await Promise.all([
      db.select().from(table).where(eq(table.date, date)),
      db
        .selectDistinct({ date: table.date })
        .from(table)
        .orderBy(desc(table.date))
        .limit(10),
      db
        .select()
        .from(attendances)
        .where(and(gte(attendances.checkIn, dayStart), lt(attendances.checkIn, dayEnd))),
      clerkClient().then((c) => c.users.getUserList({ limit: 100 })),
    ]);

    const userMap = new Map<string, { name: string; email: string; role: string }>();
    for (const u of clerkUsers.data) {
      const name =
        `${u.firstName || ""} ${u.lastName || ""}`.trim() ||
        u.emailAddresses[0]?.emailAddress ||
        "Unknown";
      userMap.set(u.id, {
        name,
        email: u.emailAddresses[0]?.emailAddress || "-",
        role: (u.publicMetadata?.role as string) || "",
      });
    }

    const lateAttendances = dayAttendances
      .filter((a) => (a.lateMinutes ?? 0) > 0 && userMap.get(a.userId)?.role === department)
      .map((a) => {
        const u = userMap.get(a.userId);
        const checkInDate = new Date(a.checkIn);
        return {
          name: u?.name || a.userId,
          shift: a.shift,
          checkInTime: checkInDate.toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          }),
          lateMinutes: a.lateMinutes ?? 0,
        };
      });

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
      lateAttendances,
    });
  } catch (error) {
    console.error("Error fetching admin logsheets:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
