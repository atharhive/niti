# Niti evaluation report

- **20 clients** processed by the deterministic pipeline
- **5/5 planted mismatches caught** (recall 100%, precision 100%)
- **100% fields correct** (parser output exactly matches ground truth)
- **~0.00 min per client automatically** vs ~45 min manually

## Pipeline time per client

```
client_01 ############################ 0.20s
client_02 ########################## 0.19s
client_03 ########################### 0.19s
client_04 ############################ 0.20s
client_05 ########################### 0.20s
client_06 ########################### 0.20s
client_07 ####################################### 0.28s
client_08 ########################### 0.19s
client_09 ########################### 0.19s
client_10 ############################## 0.21s
client_11 ########################### 0.20s
client_12 ########################### 0.20s
client_13 ############################ 0.20s
client_14 ########################### 0.20s
client_15 ############################### 0.22s
client_16 ######################################## 0.29s
client_17 ########################### 0.19s
client_18 ########################### 0.19s
client_19 ########################### 0.20s
client_20 ############################## 0.22s
```

All detections exact; all parser fields matched ground truth.
