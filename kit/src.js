// Real Carbon web components (carbon-design-system/carbon).
import '@carbon/web-components/es/components/ui-shell/index.js';
import '@carbon/web-components/es/components/button/index.js';
import '@carbon/web-components/es/components/tabs/index.js';
import '@carbon/web-components/es/components/content-switcher/index.js';
import '@carbon/web-components/es/components/tile/index.js';
import '@carbon/web-components/es/components/breadcrumb/index.js';
import '@carbon/web-components/es/components/data-table/index.js';
import '@carbon/web-components/es/components/overflow-menu/index.js';
import '@carbon/web-components/es/components/file-uploader/index.js';
import '@carbon/web-components/es/components/radio-button/index.js';
import '@carbon/web-components/es/components/pagination/index.js';
import '@carbon/web-components/es/components/modal/index.js';
import '@carbon/web-components/es/components/text-input/index.js';
import '@carbon/web-components/es/components/number-input/index.js';
import '@carbon/web-components/es/components/select/index.js';
import '@carbon/web-components/es/components/date-picker/index.js';
import '@carbon/web-components/es/components/notification/index.js';
import '@carbon/web-components/es/components/search/index.js';
import '@carbon/web-components/es/components/side-panel/index.js';
import '@carbon/web-components/es/components/tearsheet/index.js';
import '@carbon/web-components/es/components/contained-list/index.js';
import '@carbon/web-components/es/components/layer/index.js';
import '@carbon/web-components/es/components/shape-indicator/index.js';
import '@carbon/web-components/es/components/badge-indicator/index.js';
import '@carbon/web-components/es/components/skip-to-content/index.js';
import '@carbon/web-components/es/components/tag/index.js';
import '@carbon/web-components/es/components/toggle-tip/index.js';
import '@carbon/web-components/es/components/page-header/index.js';
import '@carbon/web-components/es/components/menu/index.js';

// The official White theme values (carbon-design-system/carbon, @carbon/themes), written out as CSS variables.
import { white, g100, formatTokenName } from '@carbon/themes';

// Real Carbon charts (carbon-design-system/carbon-charts).
import { StackedBarChart, SimpleBarChart, LineChart } from '@carbon/charts';
import chartsCss from '@carbon/charts/styles.css';

// Real Carbon icons (carbon-design-system/carbon, @carbon/icons).
import home from '@carbon/icons/svg/32/home.svg';
import flag from '@carbon/icons/svg/32/flag.svg';
import report from '@carbon/icons/svg/32/report.svg';
import receipt from '@carbon/icons/svg/32/receipt.svg';
import gasStation from '@carbon/icons/svg/32/gas-station.svg';
import ticket from '@carbon/icons/svg/32/ticket.svg';
import tag from '@carbon/icons/svg/32/tag.svg';
import finance from '@carbon/icons/svg/32/finance.svg';
import piggyBank from '@carbon/icons/svg/32/piggy-bank.svg';
import deliveryTruck from '@carbon/icons/svg/32/delivery-truck.svg';
import document_ from '@carbon/icons/svg/32/document.svg';
import chartColumn from '@carbon/icons/svg/32/money.svg';
import catalog from '@carbon/icons/svg/32/catalog.svg';
import recentlyViewed from '@carbon/icons/svg/32/recently-viewed.svg';
import add from '@carbon/icons/svg/32/add.svg';
import edit from '@carbon/icons/svg/32/edit.svg';
import close from '@carbon/icons/svg/32/close.svg';
import chevronLeft from '@carbon/icons/svg/32/chevron--left.svg';
import chevronRight from '@carbon/icons/svg/32/chevron--right.svg';
import arrowRight from '@carbon/icons/svg/32/arrow--right.svg';
import printer from '@carbon/icons/svg/32/printer.svg';
import checkmarkFilled from '@carbon/icons/svg/32/checkmark--filled.svg';
import warningAltFilled from '@carbon/icons/svg/32/warning--alt--filled.svg';
import errorFilled from '@carbon/icons/svg/32/error--filled.svg';
import overflowMenuVertical from '@carbon/icons/svg/32/overflow-menu--vertical.svg';
import userRole from '@carbon/icons/svg/32/user--role.svg';
import settings from '@carbon/icons/svg/32/settings.svg';

const ICONS = { home, flag, report, receipt, 'gas-station': gasStation, ticket, tag, finance, 'piggy-bank': piggyBank, 'delivery-truck': deliveryTruck,
  document: document_, money: chartColumn, catalog, 'recently-viewed': recentlyViewed, add, edit, close, 'chevron--left': chevronLeft, 'chevron--right': chevronRight,
  'arrow--right': arrowRight, printer, 'checkmark--filled': checkmarkFilled, 'warning--alt--filled': warningAltFilled, 'error--filled': errorFilled,
  'overflow-menu--vertical': overflowMenuVertical, 'user--role': userRole, settings };

const vars = (theme) => Object.keys(theme).filter((k) => typeof theme[k] === 'string').map((k) => `--cds-${formatTokenName(k)}:${theme[k]}`).join(';');
const context = '--cds-layer:var(--cds-layer-01);--cds-layer-hover:var(--cds-layer-hover-01);--cds-layer-active:var(--cds-layer-active-01);--cds-layer-selected:var(--cds-layer-selected-01);--cds-layer-selected-hover:var(--cds-layer-selected-hover-01);--cds-layer-accent:var(--cds-layer-accent-01);--cds-layer-accent-hover:var(--cds-layer-accent-hover-01);--cds-layer-accent-active:var(--cds-layer-accent-active-01);--cds-field:var(--cds-field-01);--cds-field-hover:var(--cds-field-hover-01);--cds-border-subtle:var(--cds-border-subtle-00);--cds-border-subtle-selected:var(--cds-border-subtle-selected-01);--cds-border-strong:var(--cds-border-strong-01);--cds-border-tile:var(--cds-border-tile-01)';
const style = document.createElement('style');
// Page: White theme. Header: Gray 100, Carbon's high-contrast shell.
style.textContent = `:root{${vars(white)};${context}}cds-header{${vars(g100)};${context}}` + chartsCss;
document.head.appendChild(style);

window.CarbonKit = {
  charts: { StackedBarChart, SimpleBarChart, LineChart },
  // Returns an icon as SVG markup at the given pixel size. `slot` places it inside a Carbon component.
  icon(name, size = 16, slot = '') {
    const svg = ICONS[name];
    if (!svg) return '';
    return svg.replace('<svg ', `<svg width="${size}" height="${size}" fill="currentColor" aria-hidden="true" ${slot ? `slot="${slot}" ` : ''}`);
  },
};
