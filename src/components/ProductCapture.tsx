import React, { useEffect, useRef, useState } from "react";
import { Alert, Modal, Platform, Pressable, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { File } from "expo-file-system";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { transcribe } from "../api/productAssistant";
import { HOME } from "../screens/home/homeTheme";

type Props = {
  ai: boolean; disabled: boolean; scan: (value: string) => void; draft: (value: string) => void;
  onBusy: (value: boolean) => void;
};

export function ProductCapture({ ai, disabled, scan, draft, onBusy }: Props) {
  const [permission, requestCamera] = useCameraPermissions();
  const [camera, setCamera] = useState(false);
  const scanned = useRef(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const active = useRef(false);
  const alive = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      if (active.current) {
        active.current = false;
        void recorder.stop().catch(() => {}).finally(() => {
          void setAudioModeAsync({ allowsRecording: false });
        });
      }
    };
  }, [recorder]);

  async function openCamera() {
    if (!permission?.granted && !(await requestCamera()).granted) {
      Alert.alert("Camera unavailable", "Type the barcode or enable camera access in Settings.");
      return;
    }
    scanned.current = false;
    setCamera(true);
  }

  async function finish() {
    if (!active.current) return;
    active.current = false;
    clearTimeout(timer.current);
    setRecording(false);
    let file: File | undefined;
    try {
      await recorder.stop();
      if (!recorder.uri || !alive.current) throw Error();
      file = new File(recorder.uri);
      const reply = await transcribe(await file.base64());
      if (alive.current) draft(reply.text);
    } catch {
      if (alive.current) Alert.alert("Could not transcribe", "Try a shorter question or type it.");
    } finally {
      if (alive.current) onBusy(false);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (file?.exists) file.delete();
    }
  }

  async function start() {
    onBusy(true);
    try {
      if (!(await requestRecordingPermissionsAsync()).granted || !alive.current) throw Error();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!alive.current) return;
      recorder.record({ forDuration: 31 });
      active.current = true;
      setRecording(true);
      timer.current = setTimeout(finish, 30000);
    } catch {
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (alive.current) {
        onBusy(false);
        Alert.alert("Microphone unavailable", "Check microphone permissions or type your question.");
      }
    }
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Pressable accessibilityLabel="Scan barcode" disabled={disabled} onPress={openCamera} style={{ padding: 9 }}>
        <Ionicons name="barcode-outline" size={26} color={HOME.title} />
      </Pressable>
      {ai && Platform.OS !== "web" && (
        <Pressable accessibilityLabel={recording ? "Stop and transcribe" : "Record question"}
          disabled={disabled && !recording} style={{ padding: 9 }}
          onPress={() => recording ? finish() : Alert.alert("Ask by voice",
            "Send up to 30 seconds of audio to OpenAI for transcription. Review the text before asking.",
            [{ text: "Cancel" }, { text: "Record", onPress: start }])}>
          <Ionicons name={recording ? "stop-circle" : "mic-outline"} size={25} color={recording ? HOME.red : HOME.link} />
        </Pressable>
      )}
      <Modal visible={camera} onRequestClose={() => setCamera(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: HOME.title }}>
          <Text style={{ color: "white", padding: 20 }}>Place one product barcode in view</Text>
          {camera && <CameraView style={{ flex: 1 }} facing="back" onBarcodeScanned={({ data }) => {
            if (scanned.current || !data.trim()) return;
            scanned.current = true;
            setCamera(false);
            scan(data.trim());
          }} />}
          <Pressable onPress={() => setCamera(false)}><Text style={{ color: "white", padding: 20 }}>Cancel</Text></Pressable>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
