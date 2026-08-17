import { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text } from "react-native";

import { runRepro } from "./repro";

export default function App() {
  const [lines, setLines] = useState([]);

  useEffect(() => {
    const log = (line) => {
      console.log(`[SQLITE-REPRO] ${line}`);
      setLines((prev) => [...prev, line]);
    };
    const timer = setTimeout(() => {
      runRepro(log).catch((err) => log(`harness crashed: ${err?.message ?? err}`));
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <Text style={styles.title}>expo-sqlite NPE repro — reload with “r” a few times</Text>
      <ScrollView>
        {lines.map((line, i) => (
          <Text key={i} style={line.includes("FAILED") ? styles.bad : styles.line}>
            {line}
          </Text>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", paddingTop: 40, paddingHorizontal: 12 },
  title: { fontWeight: "bold", marginBottom: 12 },
  line: { fontSize: 12, marginBottom: 2, color: "#222" },
  bad: { fontSize: 12, marginBottom: 2, color: "#c00", fontWeight: "bold" },
});
