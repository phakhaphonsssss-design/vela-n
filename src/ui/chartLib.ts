// The parts of Chart.js the summary page uses. Loaded with a dynamic import (views/analytics.ts), never at startup.
// A new chart type or option (time scale, title, ...) must be registered here, or it fails or is ignored silently.
import {
  Chart,
  BarController, DoughnutController, LineController, PolarAreaController, RadarController,
  ArcElement, BarElement, LineElement, PointElement,
  CategoryScale, LinearScale, RadialLinearScale,
  Filler, Legend, Tooltip,
} from 'chart.js';

Chart.register(
  BarController, DoughnutController, LineController, PolarAreaController, RadarController,
  ArcElement, BarElement, LineElement, PointElement,
  CategoryScale, LinearScale, RadialLinearScale,
  Filler, Legend, Tooltip,
);

export { Chart };
