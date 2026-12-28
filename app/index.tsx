import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useFocusEffect, useRouter } from 'expo-router';
import { useDatabase } from '@/contexts/DatabaseContext';
import { Marker } from '@/types';

const leafletHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map {
      height: 100%;
      margin: 0;
      padding: 0;
      -webkit-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map').setView([55.751244, 37.618423], 13);

    var tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(map);

    var tileErrorSent = false;
    tileLayer.on('tileerror', function() {
      if (!tileErrorSent && window.ReactNativeWebView) {
        tileErrorSent = true;
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'tileError' }));
      }
    });

    var markersLayer = L.layerGroup().addTo(map);
    var markerMap = {};

    window.renderMarkers = function(markers) {
      var incomingIds = {};
      markers.forEach(function(m) {
        incomingIds[m.id] = true;

        if (!markerMap[m.id]) {
          var marker = L.marker([m.latitude, m.longitude]).addTo(markersLayer);
          marker.on('click', function() {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'markerPress',
                id: m.id
              }));
            }
          });
          markerMap[m.id] = marker;
        }
      });

      Object.keys(markerMap).forEach(function(id) {
        if (!incomingIds[id]) {
          markerMap[id].remove();
          delete markerMap[id];
        }
      });
    };

    window.refreshMap = function() {
      if (window.map) {
        window.map.invalidateSize();
      }
    };

    map.on('contextmenu', function(e) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'longPress',
          latitude: e.latlng.lat,
          longitude: e.latlng.lng
        }));
      }
    });
  </script>
</body>
</html>
`;

export default function MapScreen() {
  const { getMarkers, addMarker, isLoading, error, retryInit } = useDatabase();
  const webViewRef = useRef<WebView>(null);
  const router = useRouter();
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [mapError, setMapError] = useState<string | null>(null);
  const [webViewKey, setWebViewKey] = useState(0);
  const [screenError, setScreenError] = useState<string | null>(null);

  const loadMarkers = useCallback(async () => {
    try {
      const data = await getMarkers();
      setMarkers(data);
      setScreenError(null);
    } catch (err) {
      console.error('[MapScreen] Ошибка загрузки маркеров:', err);
      setScreenError('Не удалось загрузить маркеры из базы данных');
    }
  }, [getMarkers]);

  useFocusEffect(
    useCallback(() => {
      if (!isLoading && !error) {
        loadMarkers();
        const timer = setTimeout(() => {
          webViewRef.current?.injectJavaScript(
            'window.refreshMap && window.refreshMap(); true;'
          );
        }, 100);
        return () => clearTimeout(timer);
      }
    }, [isLoading, error, loadMarkers])
  );

  const injectMarkers = useCallback(() => {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(
        `window.renderMarkers && window.renderMarkers(${JSON.stringify(markers)}); true;`
      );
    }
  }, [markers]);

  useEffect(() => {
    injectMarkers();
  }, [injectMarkers]);

  const handleMessage = async (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);

      if (data.type === 'longPress') {
        await addMarker(data.latitude, data.longitude);
        await loadMarkers();
      }

      if (data.type === 'markerPress') {
        router.push({ pathname: '/marker/[id]', params: { id: String(data.id) } });
      }

      if (data.type === 'tileError') {
        setMapError('Не удалось загрузить карту. Проверьте подключение к интернету.');
      }
    } catch (err) {
      console.error('[MapScreen] Ошибка обработки сообщения или записи маркера:', err);
      setScreenError('Не удалось сохранить маркер в базе данных');
    }
  };

  const retry = () => {
    setMapError(null);
    setWebViewKey((k) => k + 1);
  };

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Ошибка БД: {error.message}</Text>
        <Pressable style={styles.retryButton} onPress={retryInit}>
          <Text style={styles.retryButtonText}>Повторить</Text>
        </Pressable>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.errorContainer}>
        <ActivityIndicator size="large" color="#1976d2" />
        <Text style={styles.statusText}>Загрузка базы данных...</Text>
      </View>
    );
  }

  if (mapError) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>{mapError}</Text>
        <Pressable style={styles.retryButton} onPress={retry}>
          <Text style={styles.retryButtonText}>Повторить</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {screenError && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{screenError}</Text>
        </View>
      )}
      <WebView
        key={webViewKey}
        ref={webViewRef}
        style={styles.webview}
        originWhitelist={['*']}
        source={{ html: leafletHtml }}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        androidLayerType="software"
        onMessage={handleMessage}
        onLoadEnd={injectMarkers}
        onError={() => setMapError('Не удалось загрузить карту. Проверьте подключение к интернету.')}
        onHttpError={() => setMapError('Не удалось загрузить карту. Проверьте подключение к интернету.')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  webview: { flex: 1 },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    padding: 24,
  },
  errorText: {
    fontSize: 16,
    color: '#d32f2f',
    textAlign: 'center',
    marginBottom: 16,
  },
  statusText: {
    marginTop: 12,
    fontSize: 16,
    color: '#000',
  },
  retryButton: {
    backgroundColor: '#1976d2',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  banner: {
    backgroundColor: '#ffebee',
    padding: 8,
  },
  bannerText: {
    color: '#c62828',
    textAlign: 'center',
  },
});