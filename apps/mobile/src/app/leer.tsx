import { ScrollView, Text } from "react-native";
import { useMobileLibrary } from "../state";
import { dark, light, ui } from "../theme";

/** La lectura con texto real llega con su interfaz propia sobre `/api/biblia` y `/api/lecturas`. */
export default function Leer() {
  const library = useMobileLibrary();
  const colors = library.settings.theme === "light" ? light : dark;
  const es = library.settings.uiLocale === "es";
  return (
    <ScrollView contentContainerStyle={[ui.screen, { backgroundColor: colors.bg }]}>
      <Text style={[ui.title, { color: colors.ink }]}>{es ? "Lectura" : "Reading"}</Text>
      <Text style={[ui.body, { color: colors.muted }]}>{es ? "Pronto" : "Soon"}</Text>
    </ScrollView>
  );
}
