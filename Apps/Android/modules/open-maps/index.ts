import { requireNativeModule } from "expo";

type OpenMaps = { open(url: string): void };

export default requireNativeModule<OpenMaps>("OpenMaps");
