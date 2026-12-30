"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Activity,
  Droplets,
  Calendar,
  Clock,
  Users,
  AlertTriangle,
  RefreshCw,
  FileText,
} from "lucide-react";
import { ENGINE_PARAMS, LIMBAH_PARAMS, HOURS } from "@/lib/constants";

type Department = "engine" | "limbah";

interface LateAttendance {
  name: string;
  shift: string;
  checkInTime: string;
  lateMinutes: number;
}

interface LogsheetResponse {
  success: boolean;
  department: Department;
  date: string;
  data: Record<string, Record<string, string>>;
  operatorsByHour: Record<string, { name: string; email: string }>;
  operators: string[];
  recentDates: string[];
  lateAttendances?: LateAttendance[];
}

export default function LaporanClient() {
  const [department, setDepartment] = useState<Department>("engine");
  const [date, setDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [result, setResult] = useState<LogsheetResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const params = department === "engine" ? ENGINE_PARAMS : LIMBAH_PARAMS;

  useEffect(() => {
    let cancelled = false;
    async function fetchLogsheets() {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/admin/logsheets?department=${department}&date=${date}`);
        if (res.ok) {
          const json: LogsheetResponse = await res.json();
          if (!cancelled) setResult(json);
        } else {
          if (!cancelled) setResult(null);
        }
      } catch (err) {
        console.error("Failed to fetch admin logsheets:", err);
        if (!cancelled) setResult(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    fetchLogsheets();
    return () => {
      cancelled = true;
    };
  }, [department, date]);

  const checkWarning = (param: (typeof params)[number], value?: string) => {
    if (!value) return false;
    const num = parseFloat(value);
    if (isNaN(num)) return false;
    if ("max" in param && param.max !== undefined && num > param.max) return true;
    if ("min" in param && param.min !== undefined && num < param.min) return true;
    return false;
  };

  const stats = useMemo(() => {
    const data = result?.data || {};
    const filledHours = HOURS.filter((h) => {
      const row = data[h];
      return row && params.some((p) => row[p.id] !== undefined && row[p.id] !== "");
    }).length;

    let warningCount = 0;
    for (const h of HOURS) {
      const row = data[h];
      if (!row) continue;
      for (const p of params) {
        if (checkWarning(p, row[p.id])) warningCount++;
      }
    }

    return {
      filledHours,
      warningCount,
      operators: result?.operators || [],
    };
  }, [result, params]);

  return (
    <div className="space-y-8 pb-12">
      {/* Header & Department Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-agency-dark uppercase tracking-tight">
            Laporan Logsheet Operator
          </h1>
          <p className="text-gray-500 mt-1 font-medium">
            Pantau laporan operasional harian (Engine & Limbah) yang diisi oleh operator.
          </p>
        </div>

        <div className="flex bg-gray-200 rounded-xl p-1.5 border border-gray-300">
          <button
            onClick={() => setDepartment("engine")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold transition-all cursor-pointer ${
              department === "engine"
                ? "bg-agency-dark text-agency-lime shadow-md"
                : "text-gray-600 hover:text-agency-dark hover:bg-gray-100"
            }`}
          >
            <Activity className="w-4 h-4" />
            Engine (Genset)
          </button>
          <button
            onClick={() => setDepartment("limbah")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold transition-all cursor-pointer ${
              department === "limbah"
                ? "bg-agency-dark text-agency-lime shadow-md"
                : "text-gray-600 hover:text-agency-dark hover:bg-gray-100"
            }`}
          >
            <Droplets className="w-4 h-4" />
            Limbah (WWTP)
          </button>
        </div>
      </div>

      {/* Filter Tanggal & Tanggal Terbaru */}
      <div className="bg-white border border-gray-100 p-6 rounded-[2rem] shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-agency-dark font-bold uppercase tracking-wider text-sm whitespace-nowrap">
            <Calendar className="w-5 h-5 text-agency-dark" />
            Tanggal Laporan:
          </div>
          <input
            type="date"
            value={date}
            max={new Date().toISOString().split("T")[0]}
            onChange={(e) => setDate(e.target.value)}
            className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-agency-dark font-semibold focus:outline-none focus:ring-2 focus:ring-agency-lime focus:border-transparent transition-all"
          />
        </div>

        {result?.recentDates && result.recentDates.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400 mr-1">
              Riwayat Tersedia:
            </span>
            {result.recentDates.map((d) => (
              <button
                key={d}
                onClick={() => setDate(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  d === date
                    ? "bg-agency-lime text-agency-dark"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-gray-100 p-7 rounded-[2rem] shadow-xl">
          <div className="text-gray-500 font-bold mb-2 flex items-center gap-2 uppercase tracking-wider text-xs">
            <Clock className="w-4 h-4 text-blue-500" />
            Jam Terisi
          </div>
          <div className="text-4xl font-black text-agency-dark">
            {stats.filledHours}
            <span className="text-lg text-gray-400 font-bold"> / 24 Jam</span>
          </div>
        </div>

        <div className="bg-white border border-gray-100 p-7 rounded-[2rem] shadow-xl">
          <div className="text-gray-500 font-bold mb-2 flex items-center gap-2 uppercase tracking-wider text-xs">
            <Users className="w-4 h-4 text-emerald-500" />
            Operator Pengisi
          </div>
          <div className="text-lg font-extrabold text-agency-dark mt-1 truncate">
            {stats.operators.length > 0 ? stats.operators.join(", ") : "Belum ada"}
          </div>
        </div>

        <div className="bg-agency-dark border border-agency-lime/20 p-7 rounded-[2rem] shadow-xl">
          <div className="text-agency-lime font-bold mb-2 flex items-center gap-2 uppercase tracking-wider text-xs">
            <AlertTriangle className="w-4 h-4 text-agency-lime" />
            Peringatan Parameter
          </div>
          <div className="text-4xl font-black text-white">
            {stats.warningCount}
            <span className="text-sm text-gray-400 font-bold ml-2">Anomali</span>
          </div>
        </div>
      </div>

      {/* Keterangan Keterlambatan (tetap tampil meski jam logsheet kosong) */}
      {result?.lateAttendances && result.lateAttendances.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-[2rem] p-6 shadow-sm flex flex-col gap-3">
          <div className="flex items-center gap-2 text-amber-800 font-extrabold uppercase tracking-wider text-sm">
            <Clock className="w-5 h-5 text-amber-600" />
            Keterangan Keterlambatan Operator ({date})
          </div>
          <p className="text-xs text-amber-700 font-medium">
            Slot jam yang sudah lewat sebelum operator absen otomatis dikunci dan dibiarkan kosong.
          </p>
          <div className="flex flex-wrap gap-2">
            {result.lateAttendances.map((late, idx) => {
              const hrs = Math.floor(late.lateMinutes / 60);
              const mins = late.lateMinutes % 60;
              const durasi = hrs > 0 ? `${hrs} jam ${mins} menit` : `${mins} menit`;
              return (
                <div
                  key={`${late.name}-${idx}`}
                  className="bg-white border border-amber-200 px-4 py-2 rounded-xl text-sm font-bold text-amber-900 flex items-center gap-2"
                >
                  <span>{late.name}</span>
                  <span className="text-xs font-semibold text-amber-600">
                    (Shift {late.shift} • Masuk {late.checkInTime} • Telat {durasi})
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white border border-gray-100 rounded-[2rem] overflow-hidden shadow-xl relative">
        {isLoading && (
          <div className="absolute inset-0 z-20 bg-white/60 backdrop-blur-xs flex items-center justify-center">
            <RefreshCw className="w-8 h-8 text-agency-dark animate-spin" />
          </div>
        )}

        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-agency-dark" />
            <h2 className="text-lg font-bold text-agency-dark uppercase tracking-tight">
              Detail Logsheet {department === "engine" ? "Engine / Genset" : "Limbah / WWTP"} — {date}
            </h2>
          </div>
        </div>

        {!isLoading && stats.filledHours === 0 ? (
          <div className="px-8 py-16 text-center text-gray-400 font-medium">
            Belum ada laporan logsheet yang disimpan untuk tanggal <span className="font-bold text-agency-dark">{date}</span>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-agency-dark text-white text-xs uppercase tracking-widest font-bold">
                  <th className="px-6 py-4 sticky left-0 bg-agency-dark z-10">Jam</th>
                  <th className="px-6 py-4">Operator</th>
                  {params.map((p) => (
                    <th key={p.id} className="px-6 py-4 whitespace-nowrap">
                      <div>{p.name}</div>
                      <div className="text-[10px] text-agency-lime font-semibold">{p.unit}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {HOURS.map((hour) => {
                  const row = result?.data?.[hour];
                  const op = result?.operatorsByHour?.[hour];
                  const hasData = row && params.some((p) => row[p.id] !== undefined && row[p.id] !== "");

                  return (
                    <tr
                      key={hour}
                      className={`transition-colors ${
                        hasData ? "hover:bg-gray-50/80" : "bg-gray-50/30 text-gray-400"
                      }`}
                    >
                      <td className="px-6 py-3.5 font-bold text-agency-dark sticky left-0 bg-white border-r border-gray-100">
                        {hour}
                      </td>
                      <td className="px-6 py-3.5 whitespace-nowrap font-medium">
                        {op ? op.name : "-"}
                      </td>
                      {params.map((p) => {
                        const val = row?.[p.id];
                        const isWarn = checkWarning(p, val);
                        return (
                          <td key={p.id} className="px-6 py-3.5 whitespace-nowrap">
                            {val !== undefined && val !== "" ? (
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold ${
                                  isWarn
                                    ? "bg-rose-50 text-rose-600 border border-rose-200"
                                    : "text-agency-dark"
                                }`}
                              >
                                {isWarn && <AlertTriangle className="w-3.5 h-3.5" />}
                                {val}
                              </span>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
