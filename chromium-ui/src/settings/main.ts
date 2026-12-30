import '../styles/base.css';
import '../components/controls';
import './widgets';
import './vane';
import './languages';
import './profiles';
import './dialogs';
import './app';
import '../tools/vpn';
import '../tools/sync';
import { forwardBrowserShortcuts } from '../lib/embed';

forwardBrowserShortcuts();
