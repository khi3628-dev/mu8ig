"use client";

import BoatApp from "@/components/boat/BoatApp";
import RaceView3D from "./RaceView3D";

// 2D 버전과 같은 저장 데이터·규칙·메뉴 화면을 쓰고 레이스 화면만 3D로 바꿔 끼운다
export default function BoatApp3D() {
  return <BoatApp Race={RaceView3D} />;
}
