import type { Metadata } from "next";
import ChessGame from "@/components/chess-game";
import "./chess.css";

export const metadata: Metadata = {
  title: "Chess — Play the Bot",
  description: "A responsive chess game with five bot strength levels. Choose your color and play.",
};

export default function ChessPage() {
  return <ChessGame />;
}
