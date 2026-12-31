"use client";

import React, { useEffect, useRef } from "react";
import cytoscape, { type Core } from "cytoscape";
import { useTheme } from "@/components/providers";

export interface GraphPayload {
  nodes: { data: Record<string, unknown> }[];
  edges: { data: Record<string, unknown> }[];
  focus_account: string;
}

export function MuleTraceGraph({
  graph,
  visibleTxKeys,
  onSelectAccount,
}: {
  graph: GraphPayload;
  visibleTxKeys?: Set<string> | null;
  onSelectAccount?: (accountKey: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const { resolved } = useTheme();
  const isDark = resolved === "dark";

  useEffect(() => {
    if (!containerRef.current) return;

    const fg = isDark ? "#f4eef5" : "#1c1020";
    const edgeTransfer = isDark ? "#b0259a" : "#9c1f89";
    const edgeMuted = isDark ? "#52525b" : "#a1a1aa";
    const devBg = isDark ? "#3b0764" : "#f3e8ff";
    const benBg = isDark ? "#1e3a5f" : "#dbeafe";

    const filteredEdges = graph.edges.filter((e) => {
      if (!visibleTxKeys) return true;
      if (e.data.kind !== "transfer") return true;
      return visibleTxKeys.has(String(e.data.id));
    });

    cyRef.current?.destroy();
    const cy = cytoscape({
      container: containerRef.current,
      elements: [...graph.nodes, ...filteredEdges] as cytoscape.ElementDefinition[],
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            color: fg,
            "font-size": 9,
            "text-valign": "bottom",
            "text-margin-y": 5,
            "text-background-color": isDark ? "#0a0a0a" : "#ffffff",
            "text-background-opacity": 0.75,
            "text-background-padding": "2px",
            width: 28,
            height: 28,
            "border-width": 2,
            "border-color": "#71717a",
            "background-color": "#27272a",
          },
        },
        {
          selector: 'node[severity = "high"]',
          style: { "background-color": "#dc2626", "border-color": "#fca5a5" },
        },
        {
          selector: 'node[severity = "medium"]',
          style: { "background-color": "#d97706", "border-color": "#fcd34d" },
        },
        {
          selector: 'node[severity = "low"]',
          style: { "background-color": "#059669", "border-color": "#6ee7b7" },
        },
        {
          selector: 'node[kind = "focus"]',
          style: {
            width: 38,
            height: 38,
            "border-width": 4,
            "border-color": "#ff4dd2",
          },
        },
        {
          selector: 'node[kind = "device"]',
          style: {
            shape: "diamond",
            "background-color": devBg,
            "border-color": "#c084fc",
            width: 26,
            height: 26,
          },
        },
        {
          selector: 'node[kind = "beneficiary"]',
          style: {
            shape: "hexagon",
            "background-color": benBg,
            "border-color": "#60a5fa",
            width: 26,
            height: 26,
          },
        },
        {
          selector: 'edge[kind = "transfer"]',
          style: {
            width: 2,
            "line-color": edgeTransfer,
            "target-arrow-color": edgeTransfer,
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            label: "data(label)",
            "font-size": 8,
            color: fg,
            "text-background-color": isDark ? "#0a0a0a" : "#ffffff",
            "text-background-opacity": 0.85,
            "text-background-padding": "2px",
          },
        },
        {
          selector: 'edge[kind = "shared_device"], edge[kind = "shared_beneficiary"]',
          style: {
            width: 1.5,
            "line-style": "dashed",
            "line-color": edgeMuted,
            "curve-style": "haystack",
          },
        },
      ],
      layout: {
        name: "cose",
        animate: false,
        padding: 28,
        nodeRepulsion: () => 8000,
      },
    });

    if (onSelectAccount) {
      cy.on("tap", "node", (evt) => {
        const kind = evt.target.data("kind");
        if (kind === "account" || kind === "focus") {
          onSelectAccount(String(evt.target.id()));
        }
      });
    }

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [graph, visibleTxKeys, isDark, onSelectAccount]);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="h-[380px] w-full rounded-xl border border-border bg-bg"
        aria-label="Connected account network graph"
      />
      <div className="flex flex-wrap gap-3 text-[11px] text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> High risk
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Medium
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Low / Unflagged
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rotate-45 bg-purple-500" /> Shared device
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 bg-blue-500" /> Shared beneficiary
        </span>
        <span>Dashed = device/beneficiary link · Pink ring = focus account</span>
      </div>
    </div>
  );
}
