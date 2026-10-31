"use client";
import { useEffect, useRef } from "react";
import { Chart, registerables, type ChartConfiguration } from "chart.js";

Chart.register(...registerables);
Chart.defaults.color = "#78716c";
Chart.defaults.borderColor = "#f0efed";
Chart.defaults.font.size = 11;
Chart.defaults.elements.bar.borderRadius = 3;
Chart.defaults.plugins.legend.labels.boxWidth = 8;
Chart.defaults.plugins.legend.labels.boxHeight = 8;
Chart.defaults.plugins.legend.labels.usePointStyle = true;

export default function ChartCanvas({ config }: { config: ChartConfiguration }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const chart = new Chart(ref.current, config);
    return () => chart.destroy();
  }, [config]);
  return <div className="chartbox"><canvas ref={ref} /></div>;
}
