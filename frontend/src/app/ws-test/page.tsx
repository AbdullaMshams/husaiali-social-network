"use client"

import React, { useEffect, useRef, useState } from "react"

export default function WsTestPage() {
  const [connected, setConnected] = useState(false)
  const [messages, setMessages] = useState<any[]>([])
  const [lastRaw, setLastRaw] = useState<string>("")
  const [targetId, setTargetId] = useState<number>(2)
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    // Connect to backend websocket
    const ws = new WebSocket("ws://localhost:8082/ws")
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true)
      pushLog({ type: "system", text: "connected" })
    }

    ws.onmessage = (evt) => {
      setLastRaw(evt.data)
      try {
        const json = JSON.parse(evt.data)
        pushLog({ type: "incoming", json })
      } catch (err) {
        pushLog({ type: "incoming", text: evt.data })
      }
    }

    ws.onclose = () => {
      setConnected(false)
      pushLog({ type: "system", text: "disconnected" })
    }

    ws.onerror = (e) => {
      pushLog({ type: "system", text: "error" })
      console.error("ws error", e)
    }

    return () => {
      ws.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function pushLog(item: any) {
    setMessages((s) => [item, ...s].slice(0, 50))
  }

  function sendFollowRequest() {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      pushLog({ type: "system", text: "socket not ready" })
      return
    }

    // Send a follow_request message
    const payload = {
      type: "follow_request",
      to: targetId,
    }

    wsRef.current.send(JSON.stringify(payload))
    pushLog({ type: "outgoing", json: payload })
  }

  return (
    <div style={{ padding: 20, fontFamily: "Inter, Arial, sans-serif" }}>
      <h1>WebSocket Test — Follow Request</h1>

      <p>
        Connection: <strong>{connected ? "🟢 Connected" : "🔴 Disconnected"}</strong>
      </p>

      <div style={{ marginBottom: 12 }}>
        <label style={{ marginRight: 8 }}>Target user id (1-4):</label>
        <input
          type="number"
          min={1}
          max={4}
          value={targetId}
          onChange={(e) => setTargetId(Number(e.target.value))}
          style={{ width: 80, marginRight: 8 }}
        />
        <button onClick={sendFollowRequest}>Send follow_request</button>
      </div>

      <div style={{ marginBottom: 12 }}>
        <strong>Last raw message:</strong>
        <pre style={{ background: "#f6f6f6", padding: 8 }}>{lastRaw}</pre>
      </div>

      <div>
        <strong>Recent messages (newest first):</strong>
        <ul>
          {messages.map((m, idx) => (
            <li key={idx} style={{ marginBottom: 8, listStyle: "none" }}>
              <div style={{ fontSize: 12, color: "#666" }}>[{m.type || m.json?.type || "?"}]</div>
              <pre style={{ background: "#fff", padding: 8, border: "1px solid #eee" }}>
                {m.json ? JSON.stringify(m.json, null, 2) : m.text}
              </pre>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
