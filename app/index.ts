// Background tasks must be defined at module scope before the router loads.
import './src/tasks';
// Widgets and the class countdown follow the grade and settings stores, in the app and in background runs.
import { startWidgetSync } from './src/widgets';
startWidgetSync();
import 'expo-router/entry';
