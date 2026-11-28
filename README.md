# mu8ig

서로 독립된 프로젝트 3개를 모아 둔 저장소입니다. 각 폴더가 하나의 Next.js 앱이며,
설치·실행은 해당 폴더 안에서 합니다.

| 폴더 | 내용 | 상태 |
|---|---|---|
| [`naver-land-watch/`](naver-land-watch) | 네이버 부동산 관심 단지 매물 지도·알림(텔레그램)·옵시디언 내보내기 | Vercel 배포 중 |
| [`commute-companion/`](commute-companion) | 출퇴근 AI 브리핑 + 짠테크 딜 피드 | Phase 1 뼈대 |
| [`sports-toto/`](sports-toto) | 숫자 예측 게임 데모 (시뮬레이션 전용) | Phase 1 뼈대 |

## 실행

```bash
cd naver-land-watch   # 또는 다른 프로젝트 폴더
npm install
npm run dev
```

## GitHub Actions

`.github/workflows/`의 워크플로는 모두 `naver-land-watch`용입니다.
