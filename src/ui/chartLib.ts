// The parts of Chart.js the summary page uses. Loaded with a dynamic import (views/analytics.ts), never at startup.
// A new chart type or option (bars, legend, time scale, ...) must be registered here, or it fails or is ignored silently.
import { Chart, LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip } from 'chart.js';

Chart.register(LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip);

export { Chart };
