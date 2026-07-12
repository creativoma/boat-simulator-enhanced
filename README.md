# Boat Simulator Enhanced

A 3D sailing simulator built with Next.js, React, and Three.js. Steer a boat across a procedurally generated island, avoid obstacles, and explore terrain rendered in real time.

[![Next.js](https://img.shields.io/badge/Next.js-15.2-000000?logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)](https://reactjs.org/)
[![Three.js](https://img.shields.io/badge/Three.js-black?logo=three.js&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![pnpm](https://img.shields.io/badge/pnpm-F69220?logo=pnpm&logoColor=white)](https://pnpm.io/)

## Features

- Procedurally generated terrain with hills, mountains, and a water plane
- Physics-based boat movement with acceleration, rotation, and collision response
- Dynamic obstacles (trees and rocks) placed only on land
- Camera that follows the boat, with mouse-wheel zoom
- Optional collision zone visualization for debugging
- Built with shadcn/ui components and Tailwind CSS

## Tech Stack

- [Next.js 15](https://nextjs.org/) (App Router)
- [React 19](https://react.dev/)
- [Three.js](https://threejs.org/) for 3D rendering
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)
- [pnpm](https://pnpm.io/) as package manager

## Prerequisites

- Node.js 18 or higher
- pnpm 9 or higher

## Getting Started

Install dependencies:

```bash
pnpm install
```

Run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

| Command      | Description                          |
|--------------|---------------------------------------|
| `pnpm dev`   | Start the development server          |
| `pnpm build` | Build the app for production          |
| `pnpm start` | Run the production build              |
| `pnpm lint`  | Run ESLint                            |

## Controls

| Input                | Action              |
|-----------------------|---------------------|
| `W` / Arrow Up        | Move forward        |
| `S` / Arrow Down      | Move backward       |
| `A` / Arrow Left      | Turn left           |
| `D` / Arrow Right     | Turn right          |
| Mouse wheel            | Zoom in / out       |
| "Show/Hide Collisions" button | Toggle collision zone overlay |

## Project Structure

```
app/                    Next.js App Router entry point and layout
components/
  simple-terrain-map.tsx  Core Three.js scene: terrain, boat, obstacles, controls
  ui/                    shadcn/ui component library
hooks/                  Shared React hooks
lib/                    Utility functions
```

## How It Works

The terrain is generated once on mount using layered sine/cosine noise to produce elevation, which is then used to color the ground (sand, grass, hills, mountains) and to decide where trees and rocks can spawn. Boat physics run inside a `requestAnimationFrame` loop: acceleration and rotation are integrated each frame, collisions are checked against terrain height and obstacle radii, and the camera follows the boat's position and heading.

## License

MIT — see [LICENSE](LICENSE) for details.
